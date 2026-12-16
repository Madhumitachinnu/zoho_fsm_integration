# Run Zoho FSM on Windows with XAMPP

## 1. Install XAMPP

Download XAMPP for Windows (PHP 8.1 or newer) from https://www.apachefriends.org and install it in `C:\xampp`.
Open the **XAMPP Control Panel** and click **Start** next to **Apache** and **MySQL**. Both turn green.

## 2. Put the project in htdocs

Copy the whole project folder to:

```
C:\xampp\htdocs\zoho_fsm
```

If you use Git: open a terminal in `C:\xampp\htdocs` and run

```
git clone https://github.com/Madhumitachinnu/zoho_fsm.git
```

## 3. Database

### Already ran an older copy of this project? Keep your database

Do **not** delete anything. Your users, businesses and catalogue items stay.

1. Get the new code (in the project folder: `git pull`, or replace the files with the new ZIP).
2. Open http://localhost/phpmyadmin, click **Import**, and import these files in this order.
   They only add the tables that are missing, so importing a file again is safe:

   1. `Web\SignUp\signup.sql`
   2. `Web\authentication\verify.sql`
   3. `Web\authentication\password_reset.sql`
   4. `Web\GettingStarted\business.sql`
   5. `ERP\Catalogue & Pricing\catalogue.sql`
   6. `ERP\Settings\settings.sql` (new: Organization, Currency, Service Locations)
   7. `DB\upgrade_existing_database.sql` (fixes tables made by older versions)

3. Skip to step 4.

### First time on this laptop: create the database

1. Open http://localhost/phpmyadmin
2. Click **Import** at the top, choose a file, click **Import** at the bottom.
   Do this for each file below, **in this order**:

   1. `Web\SignUp\signup.sql` (this one creates the `zoho_fsm` database)
   2. `Web\authentication\verify.sql`
   3. `Web\authentication\password_reset.sql`
   4. `Web\GettingStarted\business.sql`
   5. `ERP\Catalogue & Pricing\catalogue.sql`
   6. `ERP\Settings\settings.sql`

The app connects as `root` with no password (XAMPP's default). If you gave MySQL a root password,
put it in `DB\configuration.php` (`$pass = "...";`).

## 4. Open the app

http://localhost/zoho_fsm/Web/SignUp/signup.html

The pages load fonts, jQuery and the map from the internet, so stay online.

## 5. Sign-up codes and password reset links

Without email settings, emails are not sent. They are saved as text files instead, in:

```
C:\xampp\htdocs\zoho_fsm\Web\authentication\mail_outbox
```

After you click **GET STARTED**, open the newest `.txt` file there. It has the 6-digit code.
"Forgot Password" works the same way: the newest file has the reset link.

### Optional: real emails through Gmail

1. Turn on 2-Step Verification on the Gmail account and create an **App password**
   (Google Account → Security → App passwords).
2. Create `Web\authentication\mail_config.local.php`:

```php
<?php
return [
  "username" => "your.name@gmail.com",
  "password" => "the 16 letter app password",
  "from_email" => "your.name@gmail.com"
];
```

This file is ignored by Git, so the password is never committed.

## Problems

- **Apache does not start:** another program uses port 80 (often Skype or IIS). In XAMPP, Apache → Config →
  `httpd.conf`, change `Listen 80` to `Listen 8080`, restart, and use http://localhost:8080/zoho_fsm/... instead.
- **"Could not connect to the database":** MySQL is not started in XAMPP, or step 3 was skipped.
- **Uploads fail:** make sure the folders `ERP\Catalogue & Pricing\uploads` and `ERP\Settings\uploads` exist.
