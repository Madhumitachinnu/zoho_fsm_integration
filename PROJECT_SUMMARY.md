# Zoho FSM Replica: Project Summary and AI Handoff

> **If you are an AI assistant: read this whole file before you write any code.**
> It explains what this project is, what is already built, what is left, and the rules the owner expects you to follow.
> Last updated: 17 December 2026, at commit `01cffc8` on branch `tax-onboarding`.

---

## 1. What we are doing

We are building a **replica of [Zoho FSM](https://fsm.zoho.in)** (Field Service Management: software for businesses that send technicians to customers, such as AC repair).

It is a **portfolio project for getting a developer job**. The UI and the behavior must look and work like the real Zoho FSM, with a real PHP backend and a real MySQL database behind it. The owner should be able to explain the code in an interview, so keep it clean and readable.

## 2. Tech stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript, jQuery 3.7.1. No framework, no build step |
| Icons | Bootstrap Icons 1.11.3 (CDN), images and SVGs in `Assets/` |
| Font | **Albert Sans** (Google Fonts) |
| Maps | Leaflet 1.9.4 + OpenStreetMap tiles (no API key) |
| Backend | PHP with `mysqli` and prepared statements |
| Database | MySQL, database name `zoho_fsm` |
| Email | PHPMailer (`DB/PHPMailer/`) |
| Social login | Google and LinkedIn OAuth |
| Local server | XAMPP on Windows 11, served at `http://localhost/zoho_fsm/` |

## 3. Rules (the owner's requirements)

Follow these in every task.

1. **Match the real Zoho FSM exactly.** Elements, position, size, spacing, colors, icons, texts, dropdown options, validation, behavior. Look at the real Zoho screen first (or ask for a screenshot), then build. Do not invent a design. Aim to get it right on the first try.
2. **Only exception: fonts.** Use Google Fonts (Albert Sans). Never use Zoho's fonts or the Puvi font, including inside copied CSS and SVGs.
3. **Reuse what is in `Assets/`** before adding new images. New images go in `Assets/<Module>/`.
4. **Name code files after their folder**, in snake_case. `Currency/` has `currency.html`, `currency.css`, `currency.js`. `ServiceLocations/` has `service_locations.*`. Never create generic files like `api.php`, `utils.js`, `helpers.php`, `config.php`.
5. **A second page or endpoint gets its own subfolder**, e.g. `Web/SignIn/ResetPassword/reset_password.html`.
6. **CSS per folder.** Each page folder has its own full CSS file. Do not create a shared stylesheet.
7. **Never add seed, dummy or sample data** to the code, SQL or scripts. `.sql` files contain table definitions only.
8. **When asked to enter data, enter it through the app's forms in the browser** (click Create, fill the form, click Save). Never through SQL or a script. This also applies to test data.
9. **Never create an `uploads` folder.** Uploaded files are stored as guarded `.php` files (see `FILE_GUARD` in `Web/Settings/settings.php`).
10. **Do not move or rename `DB/authentication/oauth.php`.** That exact path is the redirect URL registered with Google and LinkedIn.
11. **Never commit secrets.** `*.local.php` files hold OAuth and mail credentials and are listed in `.git/info/exclude`.
12. **After moving or renaming a file, update every reference to it.**
13. **Test in the browser before saying it is done**, and report honestly what works and what does not.
14. "Open Zoho FSM" means Zoho's real site. "Open my Zoho FSM" means this project (start at `Web/SignUp/signup.html`).

## 4. Folder structure

```
zoho_fsm/
├── Assets/                         images and SVGs, grouped by module
├── DB/
│   ├── db.php                      the MySQL connection, required by every backend file
│   ├── PHPMailer/                  third-party library
│   └── authentication/
│       ├── oauth.php               Google + LinkedIn login (do not move)
│       └── OAuthConfig/            oauth_config.local.php (secret, not in git)
├── ERP/
│   └── Catalog and Pricing/
│       ├── Services and Parts/     services_and_parts.html/.css/.js/.php/.sql
│       └── Price Books/            price_books.html/.css/.js/.php/.sql
└── Web/
    ├── LandingPage/
    ├── SignUp/                     sign up
    │   └── Verify/                 OTP verification (+ VerifyOtp/, ResendVerify/)
    ├── SignIn/                     sign in
    │   ├── ForgotPassword/
    │   └── ResetPassword/
    ├── SignOut/
    ├── Session/session.php         "is someone signed in?" endpoint
    ├── Mail/                       mail.php (+ MailConfig/mail_config.local.php, secret)
    ├── GettingStarted/             Welcome/, Business/, Timezone/
    ├── Tax/                        last onboarding step
    └── Settings/
        ├── settings.php            backend for all Setup > General pages
        ├── settings.sql
        ├── Setup/                  Setup home
        ├── Organization/           Organization Details, business hours, fiscal year
        ├── Currency/
        └── ServiceLocations/
```

## 5. How the code is written

- **A page** = `name.html` + `name.css` + `name.js` in its folder.
- **App pages** (Catalog, Settings) have an almost empty HTML file with `<main id="page">`; the page's JS renders the loader, sidebar, header and content.
- **The shell (loader, sidebar, top bar, helpers) is duplicated inside each app page's JS**, and its styles inside each page's CSS. If you change the sidebar or header, apply the change to every page that has it.
- **A backend** is `name.php`, called with `?action=...`. It checks `$_SESSION["user_id"]`, uses prepared statements and returns JSON: `{"success": true}` or `{"success": false, "message": "...", "field": "..."}`.
- **Every record belongs to a user** through `signup_id`. Always scope queries by the signed-in user.
- **Validate on both sides**: in JS for the UI, and again in PHP.
- **Cache busting**: scripts and styles are linked as `file.js?v=20`. Bump the number when you change the file.

## 6. User flow

```
Sign up  →  Verify OTP  →  Welcome  →  Business details  →  Timezone  →  Tax  →  App
Sign in  →  setup finished?  yes: App (Services and Parts)   no: Welcome
```

## 7. What is already implemented

### Authentication
- [x] Sign up with validation
- [x] Email OTP verification with resend
- [x] Sign in and sign out with PHP sessions
- [x] Sign in / sign up with Google and LinkedIn
- [x] Forgot password and reset password (hashed, expiring token)

### Onboarding
- [x] Welcome screen
- [x] Business details (industry, country, state, currency)
- [x] Timezone and language
- [x] Tax step ("Does your organization collect Tax?", with tax rates)

### ERP: Catalog and Pricing
- [x] Services and Parts: list, create, edit, delete, merge, CSV import
- [x] Services and Parts details: service tasks, job sheets, notes, attachments, timeline
- [x] Custom views, filters, column options, pagination
- [x] Price Books: list, create, edit, delete, activate / deactivate, price book items

### Settings (Setup > General)
- [x] Organization Details, including logo upload
- [x] Business hours and time zone profiles
- [x] Fiscal year
- [x] Currency: base currency plus additional currencies with exchange rates
- [x] Service Locations: list, search, create, edit, delete, with a map

## 8. Database tables

| Table | Stores | Defined in |
|---|---|---|
| `signup` | User accounts | `Web/SignUp/signup.sql` |
| `otp_verification` | OTP codes (hashed) | `Web/SignUp/Verify/verify.sql` |
| `password_reset` | Reset tokens (hashed) | `Web/SignIn/ResetPassword/reset_password.sql` |
| `business` | Company, industry, country, currency, timezone | `Web/GettingStarted/Business/business.sql` |
| `tax_configuration`, `tax_rate` | Tax onboarding answers and rates | `Web/Tax/tax.sql` |
| `org_settings` | Organization details, hours, fiscal year, logo info | `Web/Settings/settings.sql` |
| `org_currencies` | Currencies per user | `Web/Settings/settings.sql` |
| `service_locations` | Saved addresses with latitude and longitude | `Web/Settings/settings.sql` |
| `catalog_*` (8 tables) | Items, tasks, job sheets, notes, attachments, timeline, views | `ERP/Catalog and Pricing/Services and Parts/services_and_parts.sql` |
| `price_books`, `price_book_items` | Price books and their items | `ERP/Catalog and Pricing/Price Books/price_books.sql` |

## 9. Example: how one feature works end to end (map in Service Locations)

1. `service_locations.html` loads Leaflet from a CDN.
2. `service_locations.js` creates the map with `L.map()` and OpenStreetMap tiles when the form opens.
3. Clicking the map places a pin and fills the Latitude and Longitude inputs. Typing coordinates moves the pin.
4. Save calls `settings.php?action=location_save`.
5. `settings.php` validates the fields and ranges and inserts or updates `service_locations`.
6. The list re-renders, and each geo code links to that spot on openstreetmap.org.

Use this as the pattern for new features: **form → JS → `?action=` → PHP validation → MySQL → re-render.**

## 10. How to run it

1. Install XAMPP, put this folder in (or link it into) `htdocs` as `zoho_fsm`, start Apache and MySQL.
2. Run the `.sql` files in this order (foreign keys need it): `signup.sql` first, then `verify.sql`, `reset_password.sql`, `business.sql`, `tax.sql`, `settings.sql`, `services_and_parts.sql`, `price_books.sql`.
3. Check the connection values in `DB/db.php`.
4. Create the two local secret files (`oauth_config.local.php`, `mail_config.local.php`) with your own credentials.
5. Open `http://localhost/zoho_fsm/Web/SignUp/signup.html`.

## 11. What we should do next

### Known issues
- [ ] **Folder name case:** git tracks `Web/SignUp/verify/` in lowercase, but the code links to `Verify/`. It works on Windows and will break on a case-sensitive server (Linux hosting). Make them the same.
- [ ] **Narrow screens:** on the Service Locations page in a narrow window, the settings sidebar covered the "Create Service Location" button and blocked the click.
- [ ] **Git:** `main` is 2 commits behind `tax-onboarding` and needs the merge.

### Ideas for improvement
- [ ] Geocoding in Service Locations: move the map pin from the typed address (for example with OpenStreetMap's Nominatim API).

### Remaining Zoho FSM modules (not built yet)
These exist in the real Zoho FSM. **The owner decides the order, so ask which one to build before starting.**
- [ ] Dashboard
- [ ] Customers: contacts and companies
- [ ] Assets (customer equipment)
- [ ] Requests
- [ ] Estimates
- [ ] Work Orders
- [ ] Service Appointments, scheduling and dispatch
- [ ] Workforce: users, technicians, crews, skills, territories
- [ ] Invoices and payments
- [ ] Reports
- [ ] Other Setup sections beyond General

## 12. Checklist for every new task

1. Look at the same screen in the real Zoho FSM.
2. Read the closest existing page in this project and follow its pattern.
3. Create the folder and files with the naming rules above.
4. Add tables to a `.sql` file (structure only, with `signup_id`).
5. Build the UI, then the PHP actions, then connect them.
6. Test the whole flow in the browser: create, edit, delete, validation errors, reload.
7. No seed data, no leftover files, no secrets in git.
8. Tell the owner what you built, how you tested it, and what still differs from Zoho.
9. Update this file (sections 7 and 11) when something is finished.
