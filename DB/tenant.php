<?php
// Bridge between the sign-in account (`signup`) and the multi-org workforce model (`organizations` / `users`).
//
//   signup (login identity)  --1:1-->  organizations (tenant, org_id)  --has-->  users (workforce, admin row)
//
// bind_tenant() is called right after a successful sign-in / OTP verification / social login. It creates the
// organization (profiles, permissions, default territory and administrator user) the first time an account signs in,
// and puts the tenant into the session for every module:
//   $_SESSION["user_id"]     the signup id (unchanged, used by the auth pages)
//   $_SESSION["org_id"]      the tenant every module filters by
//   $_SESSION["fsm_user_id"] the workforce user (users.user_id) acting inside that org
//
// Needs an open mysqli connection ($conn, from DB/db.php). The org with id TEMPLATE_ORG_ID (seed "Field Service")
// is the template whose profiles / permission matrix / field permissions are cloned into each new org.

const TEMPLATE_ORG_ID = 1;

function bind_tenant(mysqli $conn, int $signup_id): void {
  $st = $conn->prepare("SELECT org_id, fsm_user_id, full_name, email, phone_number FROM signup WHERE signup_id = ?");
  $st->bind_param("i", $signup_id);
  $st->execute();
  $acct = $st->get_result()->fetch_assoc();
  $st->close();
  if (!$acct) return;

  $org_id = (int) ($acct["org_id"] ?? 0);
  $user_id = (int) ($acct["fsm_user_id"] ?? 0);
  if (!$org_id || !$user_id) {
    [$org_id, $user_id] = provision_org($conn, $signup_id, $acct);
  }
  $_SESSION["org_id"] = $org_id;
  $_SESSION["fsm_user_id"] = $user_id;
}

// creates the organization of a new account and returns [org_id, user_id]
function provision_org(mysqli $conn, int $signup_id, array $acct): array {
  $T = TEMPLATE_ORG_ID;
  $conn->begin_transaction();
  try {
    $name = trim((string) $acct["full_name"]) . " - Field Service";
    $st = $conn->prepare("INSERT INTO organizations (name, next_employee_no) VALUES (?, 2)");
    $st->bind_param("s", $name);
    $st->execute();
    $org = (int) $conn->insert_id;
    $st->close();

    // profiles, permission matrix, PII fields and field permissions are cloned from the template org (matched by name / key)
    $conn->query("INSERT INTO profiles (org_id, name, description, is_system, territory_based)
                  SELECT $org, name, description, is_system, territory_based FROM profiles WHERE org_id = $T");
    $conn->query("INSERT INTO permission_definitions (org_id, module_key, module_label, section, section_order, module_order, action_key, action_label, action_order, scope, ui_type, is_view_locked)
                  SELECT $org, module_key, module_label, section, section_order, module_order, action_key, action_label, action_order, scope, ui_type, is_view_locked
                  FROM permission_definitions WHERE org_id = $T");
    $conn->query("INSERT INTO profile_permissions (org_id, profile_id, permission_id, allowed)
                  SELECT $org, np.profile_id, nd.permission_id, pp.allowed
                  FROM profile_permissions pp
                  JOIN profiles op ON op.profile_id = pp.profile_id AND op.org_id = $T
                  JOIN permission_definitions od ON od.permission_id = pp.permission_id AND od.org_id = $T
                  JOIN profiles np ON np.org_id = $org AND np.name = op.name
                  JOIN permission_definitions nd ON nd.org_id = $org AND nd.module_key = od.module_key AND nd.action_key = od.action_key AND nd.scope = od.scope
                  WHERE pp.org_id = $T");
    $conn->query("INSERT INTO pii_fields (org_id, module, label, data_type, api_name)
                  SELECT $org, module, label, data_type, api_name FROM pii_fields WHERE org_id = $T");
    $conn->query("INSERT INTO field_permissions (org_id, profile_id, module, sub_tab, field, field_label, is_pii, is_required, access)
                  SELECT $org, np.profile_id, fp.module, fp.sub_tab, fp.field, fp.field_label, fp.is_pii, fp.is_required, fp.access
                  FROM field_permissions fp
                  JOIN profiles op ON op.profile_id = fp.profile_id AND op.org_id = $T
                  JOIN profiles np ON np.org_id = $org AND np.name = op.name
                  WHERE fp.org_id = $T");
    $conn->query("INSERT INTO time_off_reasons (org_id, name) SELECT $org, name FROM time_off_reasons WHERE org_id = $T");

    $res = $conn->query("SELECT profile_id FROM profiles WHERE org_id = $org AND name = 'Administrator' LIMIT 1");
    $row = $res ? $res->fetch_assoc() : null;
    $admin_profile = (int) ($row["profile_id"] ?? 0);
    if (!$admin_profile) {
      $conn->query("INSERT INTO profiles (org_id, name, description, is_system) VALUES ($org, 'Administrator', 'All permissions', 1)");
      $admin_profile = (int) $conn->insert_id;
    }

    // the account holder becomes the organization's administrator (employee 1)
    $full = trim((string) $acct["full_name"]);
    $parts = preg_split('/\s+/', $full, 2);
    $first = count($parts) > 1 ? $parts[0] : "";
    $last = count($parts) > 1 ? $parts[1] : ($full !== "" ? $full : "Administrator");
    $email = (string) $acct["email"];
    $phone = (string) ($acct["phone_number"] ?? "");
    $st = $conn->prepare("INSERT INTO users (org_id, employee_no, employee_id, first_name, last_name, email, mobile, phone, profile_id, status, is_super_admin, is_org_admin)
                          VALUES (?, 1, '1', ?, ?, ?, ?, ?, ?, 'Active', 1, 1)");
    $st->bind_param("isssssi", $org, $first, $last, $email, $phone, $phone, $admin_profile);
    $st->execute();
    $uid = (int) $conn->insert_id;
    $st->close();

    $conn->query("UPDATE organizations SET created_by = $uid WHERE org_id = $org");
    $tn = $conn->prepare("INSERT INTO territories (org_id, name, description, created_by) VALUES (?, 'Default', 'Default service territory', ?)");
    $tn->bind_param("ii", $org, $uid);
    $tn->execute();
    $terr = (int) $conn->insert_id;
    $tn->close();
    $conn->query("INSERT INTO user_territories (org_id, user_id, territory_id, start_dt, created_by) VALUES ($org, $uid, $terr, NOW(), $uid)");

    $st = $conn->prepare("UPDATE signup SET org_id = ?, fsm_user_id = ? WHERE signup_id = ?");
    $st->bind_param("iii", $org, $uid, $signup_id);
    $st->execute();
    $st->close();

    $conn->commit();
    return [$org, $uid];
  } catch (Throwable $e) {
    $conn->rollback();
    throw $e;
  }
}

// the organization name follows the business name typed in getting started
function sync_org_name(mysqli $conn, int $org_id, string $business_name): void {
  $st = $conn->prepare("UPDATE organizations SET name = ? WHERE org_id = ?");
  $st->bind_param("si", $business_name, $org_id);
  $st->execute();
  $st->close();
}
