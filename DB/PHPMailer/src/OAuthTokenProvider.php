<?php

/**
 * PHPMailer - PHP email creation and transport class.
 *
 * @see     https://github.com/PHPMailer/PHPMailer/ The PHPMailer GitHub project
 * @license https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html GNU Lesser General Public License
 */

namespace PHPMailer\PHPMailer;

/**
 * An interface for an OAuth2 token provider, used by PHPMailer and SMTP for XOAUTH2 authentication.
 */
interface OAuthTokenProvider
{
    /**
     * Generate a base64-encoded OAuth token ensuring that the access token has not expired.
     * The string to be base64 encoded should be in the form:
     * "user=<user_email_address>\001auth=Bearer <access_token>\001\001"
     *
     * @return string
     */
    public function getOauth64();
}
