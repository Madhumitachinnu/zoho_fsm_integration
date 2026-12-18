// Setup > General > Organization Details (tabs: Organization Details, Fiscal Year)
// Everything on this page is plain jQuery. The markup lives in organization.html,
// this file only shows / hides it and fills in the data.
//
// Sections:
//   1. Settings and variables (including the country, time zone and industry lists)
//   2. Small helpers (server calls, toast, pop-ups, confirm window)
//   3. Page frame (side menu, top bar, panels)
//   4. Organization Details tab (view, logo, profiles, delete)
//   5. Edit Company drawer
//   6. Business Hours drawer
//   7. Fiscal Year tab (view, form, calendar preview)
//   8. Routing and start-up

$(function () {

  /* ==========================================================
     1. SETTINGS AND VARIABLES
     ========================================================== */

  var API = "../settings.php";
  var SIGNIN_PAGE = "../../../Web/SignIn/signin.html";
  var SIGNOUT_URL = "../../../Web/SignOut/signout.php";
  var WELCOME_PAGE = "../../../ERP/GettingStarted/Welcome/welcome.html";
  var SERVICES_PAGE = "../../Catalog%20and%20Pricing/Services%20and%20Parts/services_and_parts.html";
  var DEFAULT_BACK = SERVICES_PAGE;

  var COUNTRIES = "Afghanistan|Aland Islands|Albania|Algeria|American Samoa|Andorra|Angola|Anguilla|Antarctica|Antigua and Barbuda|Argentina|Armenia|Aruba|Ashmore and Cartier Islands|Australia|Austria|Azerbaijan|Bahamas|Bahrain|Bangladesh|Barbados|Belarus|Belgium|Belize|Benin|Bermuda|Bhutan|Bolivia|Bosnia|Bosnia and Herzegovina|Botswana|Bouvet Island|Brazil|British Indian Ocean Territory|British Virgin Islands|Brunei|Bulgaria|Burkina Faso|Burundi|Cambodia|Cameroon|Canada|Cape Verde|Cayman Islands|Central African Republic|Chad|Chile|China|Christmas Island|Clipperton Island|Cocos Islands|Colombia|Comoros|Congo|Cook Islands|Coral Sea Islands|Costa Rica|Croatia|Cuba|Curacao|Cyprus|Czech Republic|DR Congo|Denmark|Djibouti|Dominica|Dominican Republic|Ecuador|Egypt|El Salvador|Equatorial Guinea|Eritrea|Estonia|Ethiopia|Falkland Islands|Faroe Islands|Fiji|Finland|France|French Guiana|French Polynesia|French Southern Territories|Gabon|Gambia|Georgia|Germany|Ghana|Gibraltar|Greece|Greenland|Grenada|Guadeloupe|Guam|Guatemala|Guernsey|Guinea|Guinea-Bissau|Guyana|Haiti|Heard Island and McDonald Islands|High Seas|Honduras|Hong Kong|Hungary|Iceland|India|Indonesia|Iran|Iraq|Ireland|Isle of Man|Israel|Italy|Côte d'Ivoire|Jamaica|Japan|Jersey|Jordan|Kazakhstan|Kenya|Kiribati|Kosova Republic|Kuwait|Kyrgyzstan|Laos|Latvia|Lebanon|Lesotho|Liberia|Libya|Liechtenstein|Lithuania|Luxembourg|Macau|Macedonia|Madagascar|Malawi|Malaysia|Maldives|Mali|Malta|Marshall Islands|Martinique|Mauritania|Mauritius|Mayotte|Mexico|Micronesia|Moldova|Monaco|Mongolia|Montenegro|Montserrat|Morocco|Mozambique|Myanmar|Namibia|Nauru|Nepal|Netherlands|Netherlands Antilles|New Caledonia|New Zealand|Nicaragua|Niger|Nigeria|Niue|Norfolk Island|North Korea|Northern Mariana Islands|Norway|Oman|Pakistan|Palau|Palestine|Panama|Papua New Guinea|Paraguay|Peru|Philippines|Pitcairn|Poland|Portugal|Puerto Rico|Qatar|Reunion|Romania|Russia|Rwanda|Saint Barthelemy|Saint Kitts and Nevis|Saint Lucia|Saint Martin|Saint Pierre and Miquelon|Saint Vincent and the Grenadines|Samoa|San Marino|Sao Tome and Principe|Saudi Arabia|Senegal|Serbia|Serbia and Montenegro|Seychelles|Sierra Leone|Singapore|Sint Maarten|Slovakia|Slovenia|Solomon Islands|Somalia|Somaliland|South Africa|South Georgia and the South Sandwich Islands|South Korea|South Sudan|Spain|Sri Lanka|Sudan|Suriname|Svalbard and Jan Mayen|Swaziland|Sweden|Switzerland|Syria|Taiwan|Tajikistan|Tanzania|Thailand|Timor Leste|Togo|Tokelau|Tonga|Trinidad and Tobago|Tunisia|Turkey|Turkmenistan|Turks and Caicos Islands|Tuvalu|U.A.E|U.S.A|Uganda|Ukraine|United Arab Emirates|United Kingdom|United States Minor Outlying Islands|Uruguay|Uzbekistan|Vanuatu|Vatican City|Venezuela|Vietnam|Virgin Islands, British|Virgin Islands, U.S.|Wallis and Futuna|Western Sahara|Yemen|Zambia|Zimbabwe".split("|");

  // time zones: "offset;display name;zone id|..."
  var TIME_ZONES = $.map("-12:00;GMT-12:00;Etc/GMT+12|-11:00;GMT-11:00;Etc/GMT+11|-11:00;West Samoa Time;MIT|-11:00;West Samoa Time;Pacific/Apia|-11:00;Samoa Standard Time;Pacific/Midway|-11:00;Niue Time;Pacific/Niue|-11:00;Samoa Standard Time;Pacific/Pago_Pago|-11:00;Samoa Standard Time;Pacific/Samoa|-11:00;Samoa Standard Time;US/Samoa|-10:00;Hawaii-Aleutian Daylight Time;America/Adak|-10:00;Hawaii-Aleutian Daylight Time;America/Atka|-10:00;GMT-10:00;Etc/GMT+10|-10:00;Hawaii Standard Time;HST|-10:00;Tokelau Time;Pacific/Fakaofo|-10:00;Hawaii Standard Time;Pacific/Honolulu|-10:00;Hawaii Standard Time;Pacific/Johnston|-10:00;Cook Is. Time;Pacific/Rarotonga|-10:00;Tahiti Time;Pacific/Tahiti|-10:00;Hawaii Standard Time;SystemV/HST10|-10:00;Hawaii-Aleutian Daylight Time;US/Aleutian|-10:00;Hawaii Standard Time;US/Hawaii|-9:30;Marquesas Time;Pacific/Marquesas|-9:00;Alaska Daylight Time;AST|-9:00;Alaska Daylight Time;America/Anchorage|-9:00;Alaska Daylight Time;America/Juneau|-9:00;Alaska Daylight Time;America/Nome|-9:00;Alaska Daylight Time;America/Yakutat|-9:00;GMT-09:00;Etc/GMT+9|-9:00;Gambier Time;Pacific/Gambier|-9:00;Alaska Standard Time;SystemV/YST9|-9:00;Alaska Daylight Time;SystemV/YST9YDT|-9:00;Alaska Daylight Time;US/Alaska|-8:00;Pacific Daylight Time;America/Dawson|-8:00;Pacific Daylight Time;America/Ensenada|-8:00;Pacific Daylight Time;America/Los_Angeles|-8:00;Pacific Daylight Time;America/Tijuana|-8:00;Pacific Daylight Time;America/Vancouver|-8:00;Pacific Daylight Time;America/Whitehorse|-8:00;Pacific Daylight Time;Canada/Pacific|-8:00;Pacific Daylight Time;Canada/Yukon|-8:00;GMT-08:00;Etc/GMT+8|-8:00;Pacific Daylight Time;Mexico/BajaNorte|-8:00;Pacific Daylight Time;PST|-8:00;Pacific Daylight Time;PST8PDT|-8:00;Pitcairn Standard Time;Pacific/Pitcairn|-8:00;Pacific Standard Time;SystemV/PST8|-8:00;Pacific Daylight Time;SystemV/PST8PDT|-8:00;Pacific Daylight Time;US/Pacific|-8:00;Pacific Daylight Time;US/Pacific-New|-7:00;Mountain Daylight Time;America/Boise|-7:00;Mountain Daylight Time;America/Cambridge_Bay|-7:00;Mountain Daylight Time;America/Chihuahua|-7:00;Mountain Standard Time;America/Dawson_Creek|-7:00;Mountain Daylight Time;America/Denver|-7:00;Mountain Daylight Time;America/Edmonton|-7:00;Mountain Standard Time;America/Hermosillo|-7:00;Mountain Daylight Time;America/Inuvik|-7:00;Mountain Daylight Time;America/Mazatlan|-7:00;Mountain Standard Time;America/Phoenix|-7:00;Mountain Daylight Time;America/Shiprock|-7:00;Mountain Daylight Time;America/Yellowknife|-7:00;Mountain Daylight Time;Canada/Mountain|-7:00;GMT-07:00;Etc/GMT+7|-7:00;Mountain Standard Time;MST|-7:00;Mountain Daylight Time;MST7MDT|-7:00;Mountain Daylight Time;Mexico/BajaSur|-7:00;Mountain Daylight Time;Navajo|-7:00;Mountain Standard Time;PNT|-7:00;Mountain Standard Time;SystemV/MST7|-7:00;Mountain Daylight Time;SystemV/MST7MDT|-7:00;Mountain Standard Time;US/Arizona|-7:00;Mountain Daylight Time;US/Mountain|-6:00;Central Standard Time;America/Belize|-6:00;Central Daylight Time;America/Cancun|-6:00;Central Daylight Time;America/Chicago|-6:00;Central Standard Time;America/Costa_Rica|-6:00;Central Standard Time;America/El_Salvador|-6:00;Central Standard Time;America/Guatemala|-6:00;Central Daylight Time;America/Indiana/Knox|-6:00;Central Daylight Time;America/Indiana/Petersburg|-6:00;Central Daylight Time;America/Indiana/Vincennes|-6:00;Eastern Daylight Time;America/Knox_IN|-6:00;Central Standard Time;America/Managua|-6:00;Central Daylight Time;America/Menominee|-6:00;Central Daylight Time;America/Merida|-6:00;Central Daylight Time;America/Mexico_City|-6:00;Central Daylight Time;America/Monterrey|-6:00;Central Daylight Time;America/North_Dakota/Center|-6:00;Central Daylight Time;America/North_Dakota/New_Salem|-6:00;Central Daylight Time;America/Rainy_River|-6:00;Central Daylight Time;America/Rankin_Inlet|-6:00;Central Standard Time;America/Regina|-6:00;Central Standard Time;America/Swift_Current|-6:00;Central Standard Time;America/Tegucigalpa|-6:00;Central Daylight Time;America/Winnipeg|-6:00;Central Daylight Time;CST|-6:00;Central Daylight Time;CST6CDT|-6:00;Central Daylight Time;Canada/Central|-6:00;Central Standard Time;Canada/East-Saskatchewan|-6:00;Central Standard Time;Canada/Saskatchewan|-6:00;Easter Is. Time;Chile/EasterIsland|-6:00;GMT-06:00;Etc/GMT+6|-6:00;Central Daylight Time;Mexico/General|-6:00;Easter Is. Time;Pacific/Easter|-6:00;Galapagos Time;Pacific/Galapagos|-6:00;Central Standard Time;SystemV/CST6|-6:00;Central Daylight Time;SystemV/CST6CDT|-6:00;Central Daylight Time;US/Central|-6:00;Eastern Daylight Time;US/Indiana-Starke|-5:00;Eastern Standard Time;America/Atikokan|-5:00;Colombia Time;America/Bogota|-5:00;Eastern Standard Time;America/Cayman|-5:00;Eastern Standard Time;America/Coral_Harbour|-5:00;Eastern Daylight Time;America/Detroit|-5:00;Acre Time;America/Eirunepe|-5:00;Eastern Daylight Time;America/Fort_Wayne|-5:00;Eastern Daylight Time;America/Grand_Turk|-5:00;Ecuador Time;America/Guayaquil|-5:00;Central Daylight Time;America/Havana|-5:00;Eastern Daylight Time;America/Indiana/Indianapolis|-5:00;Eastern Daylight Time;America/Indiana/Marengo|-5:00;Eastern Daylight Time;America/Indiana/Vevay|-5:00;Eastern Daylight Time;America/Indianapolis|-5:00;Eastern Daylight Time;America/Iqaluit|-5:00;Eastern Standard Time;America/Jamaica|-5:00;Eastern Daylight Time;America/Kentucky/Louisville|-5:00;Eastern Daylight Time;America/Kentucky/Monticello|-5:00;Peru Time;America/Lima|-5:00;Eastern Daylight Time;America/Louisville|-5:00;Eastern Daylight Time;America/Montreal|-5:00;Eastern Daylight Time;America/Nassau|-5:00;Eastern Daylight Time;America/New_York|-5:00;Eastern Daylight Time;America/Nipigon|-5:00;Eastern Standard Time;America/Panama|-5:00;Eastern Daylight Time;America/Pangnirtung|-5:00;Eastern Daylight Time;America/Port-au-Prince|-5:00;Acre Time;America/Porto_Acre|-5:00;Acre Time;America/Rio_Branco|-5:00;Eastern Daylight Time;America/Thunder_Bay|-5:00;Eastern Daylight Time;America/Toronto|-5:00;Acre Time;Brazil/Acre|-5:00;Eastern Daylight Time;Canada/Eastern|-5:00;Central Daylight Time;Cuba|-5:00;Eastern Standard Time;EST|-5:00;Eastern Daylight Time;EST5EDT|-5:00;GMT-05:00;Etc/GMT+5|-5:00;Eastern Daylight Time;IET|-5:00;Eastern Standard Time;Jamaica|-5:00;Eastern Standard Time;SystemV/EST5|-5:00;Eastern Daylight Time;SystemV/EST5EDT|-5:00;Eastern Daylight Time;US/East-Indiana|-5:00;Eastern Daylight Time;US/Eastern|-5:00;Eastern Daylight Time;US/Michigan|-4:00;Atlantic Standard Time;America/Anguilla|-4:00;Atlantic Standard Time;America/Antigua|-4:00;Atlantic Standard Time;America/Aruba|-4:00;Paraguay Time;America/Asuncion|-4:00;Atlantic Standard Time;America/Barbados|-4:00;Atlantic Standard Time;America/Blanc-Sablon|-4:00;Amazon Time;America/Boa_Vista|-4:00;Amazon Time;America/Campo_Grande|-4:00;Venezuela Time;America/Caracas|-4:00;Amazon Time;America/Cuiaba|-4:00;Atlantic Standard Time;America/Curacao|-4:00;Atlantic Standard Time;America/Dominica|-4:00;Atlantic Daylight Time;America/Glace_Bay|-4:00;Atlantic Daylight Time;America/Goose_Bay|-4:00;Atlantic Standard Time;America/Grenada|-4:00;Atlantic Standard Time;America/Guadeloupe|-4:00;Guyana Time;America/Guyana|-4:00;Atlantic Daylight Time;America/Halifax|-4:00;Bolivia Time;America/La_Paz|-4:00;Amazon Time;America/Manaus|-4:00;Atlantic Standard Time;America/Martinique|-4:00;Atlantic Daylight Time;America/Moncton|-4:00;Atlantic Standard Time;America/Montserrat|-4:00;Atlantic Standard Time;America/Port_of_Spain|-4:00;Amazon Time;America/Porto_Velho|-4:00;Atlantic Standard Time;America/Puerto_Rico|-4:00;Chile Time;America/Santiago|-4:00;Atlantic Standard Time;America/Santo_Domingo|-4:00;Atlantic Standard Time;America/St_Kitts|-4:00;Atlantic Standard Time;America/St_Lucia|-4:00;Atlantic Standard Time;America/St_Thomas|-4:00;Atlantic Standard Time;America/St_Vincent|-4:00;Atlantic Daylight Time;America/Thule|-4:00;Atlantic Standard Time;America/Tortola|-4:00;Atlantic Standard Time;America/Virgin|-4:00;Chile Time;Antarctica/Palmer|-4:00;Atlantic Daylight Time;Atlantic/Bermuda|-4:00;Falkland Is. Summer Time;Atlantic/Stanley|-4:00;Amazon Time;Brazil/West|-4:00;Atlantic Daylight Time;Canada/Atlantic|-4:00;Chile Time;Chile/Continental|-4:00;GMT-04:00;Etc/GMT+4|-4:00;Atlantic Standard Time;PRT|-4:00;Atlantic Standard Time;SystemV/AST4|-4:00;Atlantic Daylight Time;SystemV/AST4ADT|-3:30;Newfoundland Daylight Time;America/St_Johns|-3:30;Newfoundland Daylight Time;CNT|-3:30;Newfoundland Daylight Time;Canada/Newfoundland|-3:00;Argentine Time;AGT|-3:00;Brasilia Time;America/Araguaina|-3:00;Argentine Time;America/Argentina/Buenos_Aires|-3:00;Argentine Time;America/Argentina/Catamarca|-3:00;Argentine Time;America/Argentina/ComodRivadavia|-3:00;Argentine Time;America/Argentina/Cordoba|-3:00;Argentine Time;America/Argentina/Jujuy|-3:00;Argentine Time;America/Argentina/La_Rioja|-3:00;Argentine Time;America/Argentina/Mendoza|-3:00;Argentine Time;America/Argentina/Rio_Gallegos|-3:00;Argentine Time;America/Argentina/San_Juan|-3:00;Argentine Time;America/Argentina/Tucuman|-3:00;Argentine Time;America/Argentina/Ushuaia|-3:00;Brasilia Time;America/Bahia|-3:00;Brasilia Time;America/Belem|-3:00;Argentine Time;America/Buenos_Aires|-3:00;Argentine Time;America/Catamarca|-3:00;French Guiana Time;America/Cayenne|-3:00;Argentine Time;America/Cordoba|-3:00;Brasilia Time;America/Fortaleza|-3:00;Western Greenland Summer Time;America/Godthab|-3:00;Argentine Time;America/Jujuy|-3:00;Brasilia Time;America/Maceio|-3:00;Argentine Time;America/Mendoza|-3:00;Pierre & Miquelon Daylight Time;America/Miquelon|-3:00;Uruguay Time;America/Montevideo|-3:00;Suriname Time;America/Paramaribo|-3:00;Brasilia Time;America/Recife|-3:00;Argentine Time;America/Rosario|-3:00;Brasilia Time;America/Sao_Paulo|-3:00;Rothera Time;Antarctica/Rothera|-3:00;Brasilia Time;BET|-3:00;Brasilia Time;Brazil/East|-3:00;GMT-03:00;Etc/GMT+3|-2:00;Fernando de Noronha Time;America/Noronha|-2:00;South Georgia Standard Time;Atlantic/South_Georgia|-2:00;Fernando de Noronha Time;Brazil/DeNoronha|-2:00;GMT-02:00;Etc/GMT+2|-1:00;Eastern Greenland Summer Time;America/Scoresbysund|-1:00;Azores Summer Time;Atlantic/Azores|-1:00;Cape Verde Time;Atlantic/Cape_Verde|-1:00;GMT-01:00;Etc/GMT+1|0:00;Greenwich Mean Time;Africa/Abidjan|0:00;Greenwich Mean Time;Africa/Accra|0:00;Greenwich Mean Time;Africa/Bamako|0:00;Greenwich Mean Time;Africa/Banjul|0:00;Greenwich Mean Time;Africa/Bissau|0:00;Western European Time;Africa/Casablanca|0:00;Greenwich Mean Time;Africa/Conakry|0:00;Greenwich Mean Time;Africa/Dakar|0:00;Western European Time;Africa/El_Aaiun|0:00;Greenwich Mean Time;Africa/Freetown|0:00;Greenwich Mean Time;Africa/Lome|0:00;Greenwich Mean Time;Africa/Monrovia|0:00;Greenwich Mean Time;Africa/Nouakchott|0:00;Greenwich Mean Time;Africa/Ouagadougou|0:00;Greenwich Mean Time;Africa/Sao_Tome|0:00;Greenwich Mean Time;Africa/Timbuktu|0:00;Greenwich Mean Time;America/Danmarkshavn|0:00;Western European Summer Time;Atlantic/Canary|0:00;Western European Summer Time;Atlantic/Faeroe|0:00;Western European Summer Time;Atlantic/Madeira|0:00;Greenwich Mean Time;Atlantic/Reykjavik|0:00;Greenwich Mean Time;Atlantic/St_Helena|0:00;Irish Summer Time;Eire|0:00;GMT+00:00;Etc/GMT|0:00;GMT+00:00;Etc/GMT+0|0:00;GMT+00:00;Etc/GMT-0|0:00;GMT+00:00;Etc/GMT0|0:00;Greenwich Mean Time;Etc/Greenwich|0:00;Coordinated Universal Time;Etc/UCT|0:00;Coordinated Universal Time;Etc/UTC|0:00;Coordinated Universal Time;Etc/Universal|0:00;Coordinated Universal Time;Etc/Zulu|0:00;British Summer Time;Europe/Belfast|0:00;Irish Summer Time;Europe/Dublin|0:00;British Summer Time;Europe/Guernsey|0:00;British Summer Time;Europe/Isle_of_Man|0:00;British Summer Time;Europe/Jersey|0:00;Western European Summer Time;Europe/Lisbon|0:00;British Summer Time;Europe/London|0:00;British Summer Time;GB|0:00;British Summer Time;GB-Eire|0:00;Greenwich Mean Time;GMT|0:00;GMT+00:00;GMT0|0:00;Greenwich Mean Time;Greenwich|0:00;Greenwich Mean Time;Iceland|0:00;Western European Summer Time;Portugal|0:00;Coordinated Universal Time;UCT|0:00;Coordinated Universal Time;UTC|0:00;Coordinated Universal Time;Universal|0:00;Western European Summer Time;WET|0:00;Coordinated Universal Time;Zulu|1:00;Central European Time;Africa/Algiers|1:00;Western African Time;Africa/Bangui|1:00;Western African Time;Africa/Brazzaville|1:00;Central European Summer Time;Africa/Ceuta|1:00;Western African Time;Africa/Douala|1:00;Western African Time;Africa/Kinshasa|1:00;Western African Time;Africa/Lagos|1:00;Western African Time;Africa/Libreville|1:00;Western African Time;Africa/Luanda|1:00;Western African Time;Africa/Malabo|1:00;Western African Time;Africa/Ndjamena|1:00;Western African Time;Africa/Niamey|1:00;Western African Time;Africa/Porto-Novo|1:00;Central European Summer Time;Africa/Tunis|1:00;Western African Summer Time;Africa/Windhoek|1:00;Central European Summer Time;Arctic/Longyearbyen|1:00;Central European Summer Time;Atlantic/Jan_Mayen|1:00;Central European Summer Time;CET|1:00;Central European Summer Time;ECT|1:00;GMT+01:00;Etc/GMT-1|1:00;Central European Summer Time;Europe/Amsterdam|1:00;Central European Summer Time;Europe/Andorra|1:00;Central European Summer Time;Europe/Belgrade|1:00;Central European Summer Time;Europe/Berlin|1:00;Central European Summer Time;Europe/Bratislava|1:00;Central European Summer Time;Europe/Brussels|1:00;Central European Summer Time;Europe/Budapest|1:00;Central European Summer Time;Europe/Copenhagen|1:00;Central European Summer Time;Europe/Gibraltar|1:00;Central European Summer Time;Europe/Ljubljana|1:00;Central European Summer Time;Europe/Luxembourg|1:00;Central European Summer Time;Europe/Madrid|1:00;Central European Summer Time;Europe/Malta|1:00;Central European Summer Time;Europe/Monaco|1:00;Central European Summer Time;Europe/Oslo|1:00;Central European Summer Time;Europe/Paris|1:00;Central European Summer Time;Europe/Podgorica|1:00;Central European Summer Time;Europe/Prague|1:00;Central European Summer Time;Europe/Rome|1:00;Central European Summer Time;Europe/San_Marino|1:00;Central European Summer Time;Europe/Sarajevo|1:00;Central European Summer Time;Europe/Skopje|1:00;Central European Summer Time;Europe/Stockholm|1:00;Central European Summer Time;Europe/Tirane|1:00;Central European Summer Time;Europe/Vaduz|1:00;Central European Summer Time;Europe/Vatican|1:00;Central European Summer Time;Europe/Vienna|1:00;Central European Summer Time;Europe/Warsaw|1:00;Central European Summer Time;Europe/Zagreb|1:00;Central European Summer Time;Europe/Zurich|1:00;Middle Europe Summer Time;MET|1:00;Central European Summer Time;Poland|2:00;Eastern European Summer Time;ART|2:00;Central African Time;Africa/Blantyre|2:00;Central African Time;Africa/Bujumbura|2:00;Eastern European Summer Time;Africa/Cairo|2:00;Central African Time;Africa/Gaborone|2:00;Central African Time;Africa/Harare|2:00;South Africa Standard Time;Africa/Johannesburg|2:00;Central African Time;Africa/Kigali|2:00;Central African Time;Africa/Lubumbashi|2:00;Central African Time;Africa/Lusaka|2:00;Central African Time;Africa/Maputo|2:00;South Africa Standard Time;Africa/Maseru|2:00;South Africa Standard Time;Africa/Mbabane|2:00;Eastern European Time;Africa/Tripoli|2:00;Eastern European Summer Time;Asia/Amman|2:00;Eastern European Summer Time;Asia/Beirut|2:00;Eastern European Summer Time;Asia/Damascus|2:00;Eastern European Summer Time;Asia/Gaza|2:00;Eastern European Summer Time;Asia/Istanbul|2:00;Israel Standard Time;Asia/Jerusalem|2:00;Eastern European Summer Time;Asia/Nicosia|2:00;Israel Standard Time;Asia/Tel_Aviv|2:00;Central African Time;CAT|2:00;Eastern European Summer Time;EET|2:00;Eastern European Summer Time;Egypt|2:00;GMT+02:00;Etc/GMT-2|2:00;Eastern European Summer Time;Europe/Athens|2:00;Eastern European Summer Time;Europe/Bucharest|2:00;Eastern European Summer Time;Europe/Chisinau|2:00;Eastern European Summer Time;Europe/Helsinki|2:00;Eastern European Summer Time;Europe/Istanbul|2:00;Eastern European Summer Time;Europe/Kaliningrad|2:00;Eastern European Summer Time;Europe/Kiev|2:00;Eastern European Summer Time;Europe/Mariehamn|2:00;Eastern European Summer Time;Europe/Minsk|2:00;Eastern European Summer Time;Europe/Nicosia|2:00;Eastern European Summer Time;Europe/Riga|2:00;Eastern European Summer Time;Europe/Simferopol|2:00;Eastern European Summer Time;Europe/Sofia|2:00;Eastern European Summer Time;Europe/Tallinn|2:00;Eastern European Summer Time;Europe/Tiraspol|2:00;Eastern European Summer Time;Europe/Uzhgorod|2:00;Eastern European Summer Time;Europe/Vilnius|2:00;Eastern European Summer Time;Europe/Zaporozhye|2:00;Israel Standard Time;Israel|2:00;Eastern European Time;Libya|2:00;Eastern European Summer Time;Turkey|3:00;Eastern African Time;Africa/Addis_Ababa|3:00;Eastern African Time;Africa/Asmera|3:00;Eastern African Time;Africa/Dar_es_Salaam|3:00;Eastern African Time;Africa/Djibouti|3:00;Eastern African Time;Africa/Kampala|3:00;Eastern African Time;Africa/Khartoum|3:00;Eastern African Time;Africa/Mogadishu|3:00;Eastern African Time;Africa/Nairobi|3:00;Syowa Time;Antarctica/Syowa|3:00;Arabia Standard Time;Asia/Aden|3:00;Arabia Daylight Time;Asia/Baghdad|3:00;Arabia Standard Time;Asia/Bahrain|3:00;Arabia Standard Time;Asia/Kuwait|3:00;Arabia Standard Time;Asia/Qatar|3:00;Arabia Standard Time;Asia/Riyadh|3:00;Eastern African Time;EAT|3:00;GMT+03:00;Etc/GMT-3|3:00;Moscow Daylight Time;Europe/Moscow|3:00;Volgograd Summer Time;Europe/Volgograd|3:00;Eastern African Time;Indian/Antananarivo|3:00;Eastern African Time;Indian/Comoro|3:00;Eastern African Time;Indian/Mayotte|3:00;Moscow Daylight Time;W-SU|3:30;Iran Standard Time;Asia/Tehran|3:30;Iran Standard Time;Iran|4:00;Azerbaijan Summer Time;Asia/Baku|4:00;Gulf Standard Time;Asia/Dubai|4:00;Gulf Standard Time;Asia/Muscat|4:00;Georgia Time;Asia/Tbilisi|4:00;Armenia Summer Time;Asia/Yerevan|4:00;GMT+04:00;Etc/GMT-4|4:00;Samara Summer Time;Europe/Samara|4:00;Seychelles Time;Indian/Mahe|4:00;Mauritius Time;Indian/Mauritius|4:00;Reunion Time;Indian/Reunion|4:00;Armenia Summer Time;NET|4:30;Afghanistan Time;Asia/Kabul|5:00;Aqtau Time;Asia/Aqtau|5:00;Aqtobe Time;Asia/Aqtobe|5:00;Turkmenistan Time;Asia/Ashgabat|5:00;Turkmenistan Time;Asia/Ashkhabad|5:00;Tajikistan Time;Asia/Dushanbe|5:00;Pakistan Time;Asia/Karachi|5:00;Oral Time;Asia/Oral|5:00;Uzbekistan Time;Asia/Samarkand|5:00;Uzbekistan Time;Asia/Tashkent|5:00;Yekaterinburg Summer Time;Asia/Yekaterinburg|5:00;GMT+05:00;Etc/GMT-5|5:00;French Southern & Antarctic Lands Time;Indian/Kerguelen|5:00;Maldives Time;Indian/Maldives|5:00;Pakistan Time;PLT|5:30;India Standard Time;Asia/Calcutta|5:30;Sri Lanka Time;Asia/Colombo|5:30;India Standard Time;Asia/Kolkata|5:30;India Standard Time;IST|5:45;Nepal Time;Asia/Katmandu|6:00;Mawson Time;Antarctica/Mawson|6:00;Vostok Time;Antarctica/Vostok|6:00;Alma-Ata Time;Asia/Almaty|6:00;Kirgizstan Time;Asia/Bishkek|6:00;Bangladesh Time;Asia/Dacca|6:00;Bangladesh Time;Asia/Dhaka|6:00;Novosibirsk Summer Time;Asia/Novosibirsk|6:00;Omsk Summer Time;Asia/Omsk|6:00;Qyzylorda Time;Asia/Qyzylorda|6:00;Bhutan Time;Asia/Thimbu|6:00;Bhutan Time;Asia/Thimphu|6:00;Bangladesh Time;BST|6:00;GMT+06:00;Etc/GMT-6|6:00;Indian Ocean Territory Time;Indian/Chagos|6:30;Myanmar Time;Asia/Rangoon|6:30;Cocos Islands Time;Indian/Cocos|7:00;Davis Time;Antarctica/Davis|7:00;Indochina Time;Asia/Bangkok|7:00;Hovd Summer Time;Asia/Hovd|7:00;West Indonesia Time;Asia/Jakarta|7:00;Krasnoyarsk Summer Time;Asia/Krasnoyarsk|7:00;Indochina Time;Asia/Phnom_Penh|7:00;West Indonesia Time;Asia/Pontianak|7:00;Indochina Time;Asia/Saigon|7:00;Indochina Time;Asia/Vientiane|7:00;GMT+07:00;Etc/GMT-7|7:00;Christmas Island Time;Indian/Christmas|7:00;Indochina Time;VST|8:00;Western Standard Time (Australia);Antarctica/Casey|8:00;Brunei Time;Asia/Brunei|8:00;China Standard Time;Asia/Chongqing|8:00;China Standard Time;Asia/Harbin|8:00;Hong Kong Time;Asia/Hong_Kong|8:00;Irkutsk Summer Time;Asia/Irkutsk|8:00;China Standard Time;Asia/Kashgar|8:00;Malaysia Time;Asia/Kuala_Lumpur|8:00;Malaysia Time;Asia/Kuching|8:00;China Standard Time;Asia/Macao|8:00;Central Indonesia Time;Asia/Makassar|8:00;Philippines Time;Asia/Manila|8:00;China Standard Time;Asia/Shanghai|8:00;Singapore Time;Asia/Singapore|8:00;China Standard Time;Asia/Taipei|8:00;Central Indonesia Time;Asia/Ujung_Pandang|8:00;Ulaanbaatar Summer Time;Asia/Ulaanbaatar|8:00;Ulaanbaatar Summer Time;Asia/Ulan_Bator|8:00;China Standard Time;Asia/Urumqi|8:00;Western Standard Time (Australia);Australia/Perth|8:00;Western Standard Time (Australia);Australia/West|8:00;China Standard Time;CTT|8:00;GMT+08:00;Etc/GMT-8|8:00;China Standard Time;PRC|8:00;Singapore Time;Singapore|9:00;Choibalsan Summer Time;Asia/Choibalsan|9:00;East Timor Time;Asia/Dili|9:00;East Indonesia Time;Asia/Jayapura|9:00;Korea Standard Time;Asia/Pyongyang|9:00;Korea Standard Time;Asia/Seoul|9:00;Japan Standard Time;Asia/Tokyo|9:00;Yaktsk Summer Time;Asia/Yakutsk|9:00;GMT+09:00;Etc/GMT-9|9:00;Japan Standard Time;JST|9:00;Japan Standard Time;Japan|9:00;Palau Time;Pacific/Palau|9:00;Korea Standard Time;ROK|9:30;Central Standard Time (Northern Territory);ACT|9:30;Central Standard Time (South Australia);Australia/Adelaide|9:30;Central Standard Time (South Australia/New South Wales);Australia/Broken_Hill|9:30;Central Standard Time (Northern Territory);Australia/Darwin|9:30;Central Standard Time (Northern Territory);Australia/North|9:30;Central Standard Time (South Australia);Australia/South|9:30;Central Standard Time (South Australia/New South Wales);Australia/Yancowinna|10:00;Eastern Standard Time (New South Wales);AET|10:00;Dumont-d Urville Time;Antarctica/DumontDUrville|10:00;Sakhalin Summer Time;Asia/Sakhalin|10:00;Vladivostok Summer Time;Asia/Vladivostok|10:00;Eastern Standard Time (New South Wales);Australia/ACT|10:00;Eastern Standard Time (Queensland);Australia/Brisbane|10:00;Eastern Standard Time (New South Wales);Australia/Canberra|10:00;Eastern Standard Time (New South Wales);Australia/Currie|10:00;Eastern Standard Time (Tasmania);Australia/Hobart|10:00;Eastern Standard Time (Queensland);Australia/Lindeman|10:00;Eastern Standard Time (Victoria);Australia/Melbourne|10:00;Eastern Standard Time (New South Wales);Australia/NSW|10:00;Eastern Standard Time (Queensland);Australia/Queensland|10:00;Eastern Standard Time (New South Wales);Australia/Sydney|10:00;Eastern Standard Time (Tasmania);Australia/Tasmania|10:00;Eastern Standard Time (Victoria);Australia/Victoria|10:00;GMT+10:00;Etc/GMT-10|10:00;Chamorro Standard Time;Pacific/Guam|10:00;Papua New Guinea Time;Pacific/Port_Moresby|10:00;Chamorro Standard Time;Pacific/Saipan|10:00;Truk Time;Pacific/Truk|10:00;Yap Time;Pacific/Yap|10:30;Load Howe Standard Time;Australia/LHI|10:30;Load Howe Standard Time;Australia/Lord_Howe|11:00;Magadan Summer Time;Asia/Magadan|11:00;GMT+11:00;Etc/GMT-11|11:00;Vanuatu Time;Pacific/Efate|11:00;Solomon Is. Time;Pacific/Guadalcanal|11:00;Kosrae Time;Pacific/Kosrae|11:00;New Caledonia Time;Pacific/Noumea|11:00;Ponape Time;Pacific/Ponape|11:00;Solomon Is. Time;SST|11:30;Norfolk Time;Pacific/Norfolk|12:00;New Zealand Standard Time;Antarctica/McMurdo|12:00;New Zealand Standard Time;Antarctica/South_Pole|12:00;Anadyr Summer Time;Asia/Anadyr|12:00;Petropavlovsk-Kamchatski Summer Time;Asia/Kamchatka|12:00;GMT+12:00;Etc/GMT-12|12:00;Marshall Islands Time;Kwajalein|12:00;New Zealand Standard Time;NST|12:00;New Zealand Standard Time;NZ|12:00;New Zealand Standard Time;Pacific/Auckland|12:00;Fiji Time;Pacific/Fiji|12:00;Tuvalu Time;Pacific/Funafuti|12:00;Marshall Islands Time;Pacific/Kwajalein|12:00;Marshall Islands Time;Pacific/Majuro|12:00;Nauru Time;Pacific/Nauru|12:00;Gilbert Is. Time;Pacific/Tarawa|12:00;Wake Time;Pacific/Wake|12:00;Wallis & Futuna Time;Pacific/Wallis|12:45;Chatham Standard Time;NZ-CHAT|12:45;Chatham Standard Time;Pacific/Chatham|13:00;GMT+13:00;Etc/GMT-13|13:00;Phoenix Is. Time;Pacific/Enderbury|13:00;Tonga Time;Pacific/Tongatapu|14:00;GMT+14:00;Etc/GMT-14|14:00;Line Is. Time;Pacific/Kiritimati".split("|"), function (text) {
    var p = text.split(";");
    return { id: p[2], label: "(GMT " + p[0] + ") " + p[1] + " (" + p[2] + ")" };
  });

  var INDUSTRIES = {
      Residential: ["Roofing", "Garage Door", "Chimney Sweep", "General Contracting", "Swimming pool", "Pest control", "Escalator and Lift", "Garbage and waste collection", "Solar installation and maintenance", "Home services", "Landscaping and Lawn", "Handyman", "Window cleaning", "Pressure washing", "Carpet cleaning", "Plumbing", "HVAC", "Electrical Contracting", "Handyman Services", "Mechanical Contracting", "Security System Installation", "Asset Maintenance", "Painting", "Property Rental"],
      Commercial: ["HVAC and Refrigeration", "Commercial cleaning & janitorial", "Facility Maintenance", "Commercial Electrical Works", "Plumbing & Piping Services", "Elevator and Escalator", "Fire Protection and Sprinkler", "Security and CCTV", "Pest Management", "Grounds & Landscaping", "Roofing & Waterproofing", "IT & Network Infrastructure", "Mechanical Contracting", "Building Automation & Control", "Solar Installation & Maintenance", "Commercial Glass & Door Services", "Signage Installation & Maintenance", "Parking Lot and Pavement Maintenance", "Lighting Installation & Maintenance", "Commercial Painting Services", "Asset & Equipment Maintenance", "Water Treatment Services", "Waste Management & Disposal"]
  };

  var DATE_FORMATS = ["MM-dd-yy", "MM/dd/yy", "MM.dd.yy", "dd-MM-yy", "dd/MM/yy", "dd.MM.yy", "yy-MM-dd", "yy/MM/dd", "yy.MM.dd", "MM-dd-yyyy", "MM/dd/yyyy", "MM.dd.yyyy", "dd-MM-yyyy", "dd/MM/yyyy", "dd.MM.yyyy", "yyyy-MM-dd", "yyyy/MM/dd", "yyyy.MM.dd", "dd MMM yyyy", "dd MMMM yyyy", "MMMM dd, yyyy", "EEE, MMMM dd, yyyy", "EEEEEE, MMMM dd, yyyy", "MMM dd, yyyy", "yyyy MM dd", "yyyy年MM月dd日"];
  var WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  var MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var PROFILES = ["Administrator"];            // profiles that can be added for time zone switching
  var HOURS_LABEL = { "24x7": "24 Hours X 7 days", "24x5": "24 Hours X 5 days", custom: "Custom Hours" };

  var FISCAL_FORMATS = [
      { id: "4-4-5", title: "4 Quarters per year, 13 weeks per Quarter", lines: ["In each quarter,", "Period 1 has 4 weeks", "Period 2 has 4 weeks", "Period 3 has 5 weeks"], weeks: [4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 5] },
      { id: "4-5-4", title: "4 Quarters per year, 13 weeks per Quarter", lines: ["In each quarter,", "Period 1 has 4 weeks", "Period 2 has 5 weeks", "Period 3 has 4 weeks"], weeks: [4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 5, 4] },
      { id: "5-4-4", title: "4 Quarters per year, 13 weeks per Quarter", lines: ["In each quarter,", "Period 1 has 5 weeks", "Period 2 has 4 weeks", "Period 3 has 4 weeks"], weeks: [5, 4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4] },
      { id: "3-3-3-4", title: "4 Quarters per year, 13 periods per year, 4 weeks per period", lines: ["Quarter 1 has 3 periods", "Quarter 2 has 3 periods", "Quarter 3 has 3 periods", "Quarter 4 has 4 periods"], quarters: [3, 3, 3, 4] },
      { id: "3-3-4-3", title: "4 Quarters per year, 13 periods per year, 4 weeks per period", lines: ["Quarter 1 has 3 periods", "Quarter 2 has 3 periods", "Quarter 3 has 4 periods", "Quarter 4 has 3 periods"], quarters: [3, 3, 4, 3] },
      { id: "3-4-3-3", title: "4 Quarters per year, 13 periods per year, 4 weeks per period", lines: ["Quarter 1 has 3 periods", "Quarter 2 has 4 periods", "Quarter 3 has 3 periods", "Quarter 4 has 3 periods"], quarters: [3, 4, 3, 3] },
      { id: "4-3-3-3", title: "4 Quarters per year, 13 periods per year, 4 weeks per period", lines: ["Quarter 1 has 4 periods", "Quarter 2 has 3 periods", "Quarter 3 has 3 periods", "Quarter 4 has 3 periods"], quarters: [4, 3, 3, 3] }
  ];

  var user = null;          // the signed-in person
  var data = null;          // answer of settings.php?action=org: {business, settings, currency}
  var openToast = null;
  var confirmAction = null;

  // drawer state
  var companySnapshot = "";
  var hoursSnapshot = "";
  var saving = false;

  // fiscal year form state
  var cfg = {};
  var cfgStart = "";


  /* ==========================================================
     2. SMALL HELPERS
     ========================================================== */

  // method "GET" for reading, "POST" for every change; files = list of File objects to upload.
  // The promise fails (and a red toast is shown) when the server says success:false,
  // except for field errors, which the forms show next to the field.
  function callApi(action, payload, method, files) {
    var request;
    if (method === "POST") {
      var body = new FormData();
      body.append("data", JSON.stringify(payload || {}));
      $.each(files || [], function (i, f) { body.append("files[]", f, f.name); });
      request = $.ajax({
        url: API + "?action=" + encodeURIComponent(action),
        method: "POST", data: body, processData: false, contentType: false, dataType: "json"
      });
    } else {
      request = $.ajax({ url: API, data: $.extend({ action: action }, payload || {}), dataType: "json", cache: false });
    }
    return request.then(function (res) {
      if (res.signed_in === false) {
        location.replace(SIGNIN_PAGE);
        return $.Deferred().promise();
      }
      if (!res.success) {
        if (res.no_business) { location.replace(WELCOME_PAGE); return $.Deferred().promise(); }
        if (!res.field) showToast(res.message || "Something went wrong", true);
        return $.Deferred().reject(res);
      }
      return res;
    }, function () {
      showToast("Could not reach the server, please try again", true);
      return $.Deferred().reject();
    });
  }

  function showToast(message, isError) {
    $("#toast_text").text(message);
    $("#toast").toggleClass("error", !!isError).prop("hidden", false);
    $("#toast_icon").attr("class", "ok bi " + (isError ? "bi-exclamation-circle-fill" : "bi-check-circle-fill"));
    clearTimeout(openToast);
    openToast = setTimeout(function () { $("#toast").prop("hidden", true); }, 4000);
  }
  $("#toast_close").on("click", function () { $("#toast").prop("hidden", true); });

  function closePopups() { $(".pop").prop("hidden", true); }
  function openPopup($pop, $anchor, alignRight) {
    closePopups();
    $pop.prop("hidden", false);
    var box = $anchor[0].getBoundingClientRect();
    var left = alignRight ? box.right - $pop.outerWidth() : box.left;
    $pop.css({ left: Math.max(6, left), top: box.bottom + 4 });
  }
  $(document).on("mousedown", function (e) {
    if (!$(e.target).closest(".pop").length) closePopups();
  });

  function askConfirm(title, text, okLabel, onOk) {
    $("#confirm_title").text(title);
    $("#confirm_text").text(text);
    $("#confirm_ok").text(okLabel);
    confirmAction = onOk;
    $("#confirm_modal").prop("hidden", false);
  }
  $("#confirm_cancel").on("click", function () { $("#confirm_modal").prop("hidden", true); });
  $("#confirm_ok").on("click", function () {
    $("#confirm_modal").prop("hidden", true);
    if (confirmAction) confirmAction();
  });

  function showUserEverywhere() {
    if (!user) return;
    $(".user_letter").text((user.full_name || "?").trim().charAt(0).toUpperCase());
  }
  // "--" for an empty value
  function orDash(value) { return value ? value : "--"; }

  // fills a <select> with plain text options (the first one can be an empty "Select")
  function fillSelect($select, list, firstLabel) {
    $select.empty();
    if (firstLabel !== undefined) $select.append($("<option></option>").val("").text(firstLabel));
    $.each(list, function (i, item) { $select.append($("<option></option>").val(item).text(item)); });
  }

  // "Dec 18, 2026"
  var MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function formatDay(date) {
    if (typeof date === "string") { var p = date.split(/[- :]/); date = new Date(p[0], p[1] - 1, p[2]); }
    return MONTHS_SHORT[date.getMonth()] + " " + ("0" + date.getDate()).slice(-2) + ", " + date.getFullYear();
  }

  // time slots every 30 minutes: "12:00 AM" ... "11:30 PM"
  function timeSlots() {
    var out = [];
    for (var m = 0; m < 24 * 60; m += 30) {
      var h = Math.floor(m / 60), mm = m % 60;
      out.push(("0" + (h % 12 || 12)).slice(-2) + ":" + ("0" + mm).slice(-2) + (h < 12 ? " AM" : " PM"));
    }
    return out;
  }
  function timeZoneLabel(id) {
    var found = $.grep(TIME_ZONES, function (z) { return z.id === id; })[0];
    return found ? found.label : id || "";
  }

  // error messages sit under the field: showError("company", "c_company", "text")
  function clearErrors($scope) {
    $scope.find(".err").prop("hidden", true);
    $scope.find(".bad").removeClass("bad");
  }
  function showError(field, inputId, message) {
    $("#e_" + field).text(message).prop("hidden", false);
    $("#" + inputId).addClass("bad");
  }
  $(".drawer, .modal").on("input change", ".inp", function () {
    $(this).removeClass("bad").closest(".field").find(".err").prop("hidden", true);
  });


  /* ==========================================================
     3. PAGE FRAME: side menu, top bar, panels
     ========================================================== */

  function backUrl() {
    var stored = sessionStorage.getItem("fsm_setup_back");
    if (!stored) return DEFAULT_BACK;
    try {
      var url = new URL(stored, location.href);
      if (url.origin === location.origin && url.pathname.indexOf("/ERP/") >= 0) return url.href;
    } catch (e) { /* nothing stored */ }
    return DEFAULT_BACK;
  }
  $("#set_back").attr("href", backUrl());

  $(".ss_nav").on("click", ".ss_group", function () { $(this).toggleClass("open"); });
  $("#menu_search").on("input", function () {
    var term = $.trim(this.value).toLowerCase();
    var any = false;
    $(".ss_group").each(function () {
      var $group = $(this);
      var hits = 0;
      $group.next(".ss_items").children().each(function () {
        var show = !term || $(this).text().toLowerCase().indexOf(term) >= 0 || $group.text().toLowerCase().indexOf(term) >= 0;
        $(this).toggle(show);
        if (show) hits++;
      });
      $group.toggle(hits > 0).toggleClass("open", hits > 0 || !term);
      if (hits) any = true;
    });
    $("#menu_none").prop("hidden", any);
  });

  $("#btn_quick").on("click", function () { openPopup($("#pop_quick"), $(this), true); });
  $("#pop_quick .pop_item").on("click", function () {
    sessionStorage.setItem("fsm_create", $(this).data("create"));
    location.href = SERVICES_PAGE;
  });
  $("#btn_bell").on("click", function () { $("#notify_panel").prop("hidden", false); });
  $("#btn_user").on("click", function () { $("#profile_panel").prop("hidden", false); });
  $(".panel_wrap").on("mousedown", function (e) { if (e.target === this) $(this).prop("hidden", true); });
  $(".panel_wrap .x").on("click", function () { $(this).closest(".panel_wrap").prop("hidden", true); });
  $(".p_chips").on("click", "button", function () { $(this).addClass("on").siblings().removeClass("on"); });
  $("#btn_signout").on("click", function () {
    $.post(SIGNOUT_URL).always(function () { location.replace(SIGNIN_PAGE); });
  });

  // Escape closes the top-most thing that is open
  $(document).on("keydown", function (e) {
    if (e.key !== "Escape") return;
    if ($(".pop:visible").length) { closePopups(); return; }
    var $modal = $(".modal_wrap:visible").last();
    if ($modal.length) { $modal.prop("hidden", true); return; }
    if ($("#hours_drawer:visible").length) { tryCloseHours(); return; }
    if ($("#company_drawer:visible").length) { tryCloseCompany(); return; }
    $(".panel_wrap").prop("hidden", true);
  });


  /* ==========================================================
     4. ORGANIZATION DETAILS TAB
     ========================================================== */

  function loadOrg() {
    return callApi("org", {}, "GET").then(function (res) { data = res; });
  }
  function refresh() {
    return loadOrg().then(route);
  }

  function drawDetails() {
    var b = data.business, s = data.settings;

    // logo
    var hasLogo = !!s.has_logo;
    $("#logo_box").toggleClass("has", hasLogo).attr("title", hasLogo ? s.logo_name : "Add Logo");
    $("#logo_box .bld, #logo_box .add").toggle(!hasLogo);
    $("#logo_img").prop("hidden", !hasLogo);
    if (hasLogo) $("#logo_img").attr("src", "../settings.php?action=logo&t=" + Date.now());

    // basic information
    $("#v_company").text(orDash(b.business_name));
    $("#v_industry").text(orDash(b.industry_type ? b.industry_type + " (" + b.industry + ")" : ""));
    $("#v_website").text(orDash(s.website));
    $("#v_phone").text(orDash(s.phone));
    $("#v_mobile").text(orDash(s.mobile));
    $("#v_fax").text(orDash(s.fax));

    // address, one line each
    var cityLine = [s.city, [b.state, s.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    var lines = [s.street, cityLine, b.country].filter(Boolean);
    var $address = $("#v_address").empty().toggleClass("none", !lines.length);
    if (!lines.length) $address.text("No Location Information");
    $.each(lines, function (i, line) {
      if (i) $address.append("<br>");
      $address.append(document.createTextNode(line));
    });

    // preferences
    $("#v_currency").text(data.currency.name + " - " + data.currency.code);
    $("#v_timezone").text(orDash(timeZoneLabel(b.timezone)));
    $("#v_date_format").text(orDash(s.date_format));
    $("#v_time_format").text(orDash(s.time_format));
    $("#v_distance_unit").text(orDash(s.distance_unit));

    drawHoursSummary();
    drawProfiles();
  }

  function drawHoursSummary() {
    var s = data.settings, h = s.hours;
    $("#hours_rows").prop("hidden", !h);
    if (!h) return;
    $("#v_hours_type").text(HOURS_LABEL[s.hours_type]);
    $("#v_week").text(orDash(s.week_start));
    $("#row_days").prop("hidden", s.hours_type === "24x7");
    $("#v_days").text(h.days.join(", "));
    $("#row_timing").prop("hidden", s.hours_type !== "custom");
    var $timing = $("#v_timing").empty();
    if (s.timing_mode === "same") {
      $timing.text(h.start + " - " + h.end);
    } else {
      $.each(h.days, function (i, day) {
        if (i) $timing.append("<br>");
        $timing.append(document.createTextNode(day + ": " + h.per_day[day].start + " - " + h.per_day[day].end));
      });
    }
  }

  // the "?" outside is only for the section arrows: clicking a title folds the section
  $(".org_sec_head .tg").on("click", function () { $(this).closest(".org_sec").toggleClass("closed"); });

  // ---- logo ----
  $("#logo_box").on("click", function (e) {
    if (!data.settings.has_logo && !$(e.target).closest("button").length) $("#logo_file").trigger("click");
  });
  $("#logo_change").on("click", function () { $("#logo_file").trigger("click"); });
  $("#logo_delete").on("click", function () {
    askConfirm("Delete Logo", "Are you sure you want to delete the organization logo?", "Delete", function () {
      callApi("logo_delete", {}, "POST").then(function () { showToast("Logo deleted"); refresh(); });
    });
  });
  $("#logo_file").on("change", function () {
    var f = this.files[0];
    this.value = "";
    if (!f) return;
    if (!/\.(jpe?g|png|gif|bmp)$/i.test(f.name)) { showToast("Upload a logo of type jpg, jpeg, png, gif or bmp", true); return; }
    if (f.size > 1024 * 1024) { showToast("Logo size should not exceed 1 MB", true); return; }
    callApi("logo_upload", {}, "POST", [f]).then(function () { showToast("Logo updated"); refresh(); });
  });

  // ---- profiles (time zone switching) ----
  function drawProfiles() {
    var have = data.settings.profiles;
    $("#profile_chips .dyn").remove();
    $.each(have, function (i, name) {
      var $chip = $($.trim($("#profile_chip_template").html())).addClass("dyn");
      $chip.find(".p_name").text(name);
      $chip.find(".rm_profile").data("name", name);
      $("#profile_chips").append($chip);
    });
    $("#add_profile").toggle(have.length < PROFILES.length);
  }
  function saveProfiles(list, message) {
    return callApi("profiles_save", { profiles: list }, "POST").then(function () { showToast(message); refresh(); });
  }
  $("#profile_chips").on("click", ".rm_profile", function () {
    var name = $(this).data("name");
    saveProfiles($.grep(data.settings.profiles, function (p) { return p !== name; }), "Profile removed");
  });
  $("#add_profile").on("click", function () {
    var have = data.settings.profiles;
    var $box = $("#profile_choices").empty();
    $.each(PROFILES, function (i, name) {
      if (have.indexOf(name) >= 0) return;
      $("<label><input type='checkbox'><span></span></label>").find("input").val(name).end().find("span").text(name).end().appendTo($box);
    });
    $("#e_profile").prop("hidden", true);
    $("#profile_modal").prop("hidden", false);
  });
  $("#profile_choices").on("change", "input", function () { $("#e_profile").prop("hidden", true); });
  $("#profile_cancel").on("click", function () { $("#profile_modal").prop("hidden", true); });
  $("#profile_save").on("click", function () {
    var picked = $("#profile_choices input:checked").map(function () { return this.value; }).get();
    if (!picked.length) { $("#e_profile").prop("hidden", false); return; }
    $("#profile_modal").prop("hidden", true);
    saveProfiles(data.settings.profiles.concat(picked), picked.length > 1 ? "Profiles added" : "Profile added");
  });

  // ---- delete the whole organization ----
  $("#org_delete").on("click", function () {
    $("#del_confirm").val("").removeClass("bad");
    $("#e_confirm").prop("hidden", true);
    $("#delete_modal").prop("hidden", false);
    $("#del_confirm").trigger("focus");
  });
  $("#delete_cancel").on("click", function () { $("#delete_modal").prop("hidden", true); });
  $("#delete_ok").on("click", function () {
    if ($.trim($("#del_confirm").val()) !== "DELETE") {
      $("#del_confirm").addClass("bad");
      $("#e_confirm").prop("hidden", false);
      return;
    }
    callApi("org_delete", { confirm: "DELETE" }, "POST").then(function () {
      sessionStorage.removeItem("fsm_setup_back");
      location.replace(WELCOME_PAGE);
    });
  });


  /* ==========================================================
     5. EDIT COMPANY DRAWER
     ========================================================== */

  fillSelect($("#c_country"), COUNTRIES, "Select");
  $("#c_timezone").append("<option value=''>Select</option>");
  $.each(TIME_ZONES, function (i, z) { $("#c_timezone").append($("<option></option>").val(z.id).text(z.label)); });
  fillSelect($("#c_date_format"), DATE_FORMATS, "Select");
  $("#c_time_format").prepend("<option value=''>Select</option>");
  $("#c_distance_unit").prepend("<option value=''>Select</option>");

  // the industry type list depends on Residential / Commercial
  function fillIndustryTypes(keep) {
    var kind = $("input[name=industry]:checked").val();
    var $select = $("#c_industry_type");
    if (!kind) { $select.prop("hidden", true).empty(); return; }
    fillSelect($select, INDUSTRIES[kind], "Select");
    $select.val(keep || "").prop("hidden", false);
  }
  $("input[name=industry]").on("change", function () { fillIndustryTypes(""); });

  function readCompany() {
    return {
      company: $.trim($("#c_company").val()),
      industry: $("input[name=industry]:checked").val() || "",
      industry_type: $("#c_industry_type").val() || "",
      website: $.trim($("#c_website").val()),
      phone: $.trim($("#c_phone").val()),
      mobile: $.trim($("#c_mobile").val()),
      fax: $.trim($("#c_fax").val()),
      country: $("#c_country").val(),
      street: $.trim($("#c_street").val()),
      city: $.trim($("#c_city").val()),
      state: $.trim($("#c_state").val()),
      zip: $.trim($("#c_zip").val()),
      timezone: $("#c_timezone").val(),
      date_format: $("#c_date_format").val(),
      time_format: $("#c_time_format").val(),
      distance_unit: $("#c_distance_unit").val()
    };
  }

  $("#org_edit").on("click", function () {
    var b = data.business, s = data.settings;
    clearErrors($("#company_drawer"));
    $("#c_company").val(b.business_name || "");
    $("input[name=industry]").prop("checked", false).filter("[value='" + b.industry + "']").prop("checked", true);
    fillIndustryTypes(b.industry_type);
    $("#c_website").val(s.website || "");
    $("#c_phone").val(s.phone || "");
    $("#c_mobile").val(s.mobile || "");
    $("#c_fax").val(s.fax || "");
    $("#c_country").val(b.country || "");
    $("#c_street").val(s.street || "");
    $("#c_city").val(s.city || "");
    $("#c_state").val(b.state || "");
    $("#c_zip").val(s.zip || "");
    $("#c_timezone").val(b.timezone || "");
    $("#c_date_format").val(s.date_format || "");
    $("#c_time_format").val(s.time_format || "");
    $("#c_distance_unit").val(s.distance_unit || "");
    $("#company_drawer").prop("hidden", false);
    $("#c_company").trigger("focus");
    companySnapshot = JSON.stringify(readCompany());
  });

  function closeCompany() { $("#company_drawer").prop("hidden", true); }
  function tryCloseCompany() {
    if (saving) return;
    if (JSON.stringify(readCompany()) === companySnapshot) { closeCompany(); return; }
    askConfirm("Discard changes?", "The changes you made have not been saved.", "Discard", closeCompany);
  }
  $("#company_close, #company_cancel").on("click", tryCloseCompany);
  $("#company_drawer").on("mousedown", function (e) { if (e.target === this) tryCloseCompany(); });

  $("#company_save").on("click", function () {
    clearErrors($("#company_drawer"));
    var payload = readCompany();
    if (!payload.company) { showError("company", "c_company", "Company Name is mandatory"); $("#c_company").trigger("focus"); return; }
    saving = true;
    $("#company_save").prop("disabled", true);
    callApi("org_save", payload, "POST").then(function () {
      closeCompany();
      showToast("Organization details updated");
      return refresh();
    }, function (res) {
      // the server names the field that is wrong
      if (res && res.field) {
        var inputs = { industry: "c_industry_box", industry_type: "c_industry_type", website: "c_website", phone: "c_phone", mobile: "c_mobile", fax: "c_fax", timezone: "c_timezone", date_format: "c_date_format", time_format: "c_time_format", distance_unit: "c_distance_unit" };
        var inputId = inputs[res.field];
        if (res.field === "industry_type") res.field = "industry";
        if (inputId) { showError(res.field, inputId, res.message); $("#" + inputId).trigger("focus"); }
      }
    }).always(function () {
      saving = false;
      $("#company_save").prop("disabled", false);
    });
  });


  /* ==========================================================
     6. BUSINESS HOURS DRAWER
     ========================================================== */

  var SLOTS = timeSlots();
  fillSelect($(".slot"), SLOTS);
  fillSelect($("#h_week"), WEEKDAYS, "Select Weekday");

  function hoursType() { return $("input[name=htype]:checked").val(); }
  function hoursMode() { return $("input[name=hmode]:checked").val(); }

  // shows the parts of the form that belong to the chosen option
  function drawHoursForm() {
    var type = hoursType();
    var custom = type === "custom";
    var different = custom && hoursMode() === "different";
    $("#h_timing").prop("hidden", !custom);
    $("#h_same_times").toggle(hoursMode() === "same");
    $("#h_days_plain_row").prop("hidden", type === "24x7" || different);
    $("#h_days_rows_row").prop("hidden", type === "24x7" || !different);
  }
  $("input[name=htype], input[name=hmode]").on("change", drawHoursForm);

  // the two lists of day boxes always show the same ticks
  $("#hours_drawer").on("change", ".day_chk", function () {
    $(".day_chk[value='" + this.value + "']").prop("checked", this.checked);
    $("#e_days, #e_days2").prop("hidden", true);
  });

  function readHours() {
    var days = $.grep(WEEKDAYS, function (day) { return $("#h_days_plain .day_chk[value='" + day + "']").prop("checked"); });
    var perDay = {};
    $.each(days, function (i, day) {
      perDay[day] = { start: $(".day_start[data-day='" + day + "']").val(), end: $(".day_end[data-day='" + day + "']").val() };
    });
    return {
      type: hoursType(), week_start: $("#h_week").val(), mode: hoursMode() || "same", days: days,
      start: $("#h_start").val(), end: $("#h_end").val(), per_day: perDay
    };
  }

  $("#hours_cfg").on("click", function () {
    var s = data.settings, h = s.hours || { days: [], start: null, end: null, per_day: {} };
    clearErrors($("#hours_drawer"));
    $("input[name=htype]").prop("checked", false).filter("[value='" + (s.hours ? s.hours_type : "24x7") + "']").prop("checked", true);
    $("input[name=hmode]").prop("checked", false).filter("[value='" + (s.hours ? s.timing_mode : "same") + "']").prop("checked", true);
    $("#h_week").val(s.week_start || "");
    $("#h_start").val(h.start || "09:00 AM");
    $("#h_end").val(h.end || "06:00 PM");
    $(".day_chk").each(function () { $(this).prop("checked", h.days.indexOf(this.value) >= 0); });
    $.each(WEEKDAYS, function (i, day) {
      var p = h.per_day[day] || { start: "09:00 AM", end: "06:00 PM" };
      $(".day_start[data-day='" + day + "']").val(p.start);
      $(".day_end[data-day='" + day + "']").val(p.end);
    });
    drawHoursForm();
    $("#hours_drawer").prop("hidden", false);
    hoursSnapshot = JSON.stringify(readHours());
  });

  function closeHours() { $("#hours_drawer").prop("hidden", true); }
  function tryCloseHours() {
    if (saving) return;
    if (JSON.stringify(readHours()) === hoursSnapshot) { closeHours(); return; }
    askConfirm("Discard changes?", "The changes you made have not been saved.", "Discard", closeHours);
  }
  $("#hours_close, #hours_cancel").on("click", tryCloseHours);
  $("#hours_drawer").on("mousedown", function (e) { if (e.target === this) tryCloseHours(); });

  $("#hours_save").on("click", function () {
    clearErrors($("#hours_drawer"));
    var v = readHours();
    var daysError = hoursMode() === "different" && v.type === "custom" ? "e_days2" : "e_days";
    if (v.type !== "24x7" && !v.days.length) { $("#" + daysError).text("Please select the business days").prop("hidden", false); return; }
    saving = true;
    $("#hours_save").prop("disabled", true);
    callApi("hours_save", v, "POST").then(function () {
      closeHours();
      showToast("Business hours updated");
      return refresh();
    }, function (res) {
      if (res && res.field === "start") $("#e_start").text(res.message).prop("hidden", false);
      else if (res && res.field === "days") $("#" + daysError).text(res.message).prop("hidden", false);
      else if (res && res.field === "week_start") $("#e_week_start").text(res.message).prop("hidden", false);
    }).always(function () {
      saving = false;
      $("#hours_save").prop("disabled", false);
    });
  });


  /* ==========================================================
     7. FISCAL YEAR TAB
     ========================================================== */

  function formatById(id) {
    return $.grep(FISCAL_FORMATS, function (f) { return f.id === id; })[0] || FISCAL_FORMATS[0];
  }
  // weeks of every period of a custom fiscal year (12 or 13 periods)
  function periodWeeks(f) {
    if (f.weeks) return f.weeks;
    var out = [];
    $.each(f.quarters, function (i, n) { for (var k = 0; k < n; k++) out.push(4); });
    return out;
  }
  // which quarter / period number a period belongs to
  function quarterOf(f, index) {
    var sizes = f.quarters || [3, 3, 3, 3], total = 0;
    for (var q = 0; q < sizes.length; q++) {
      total += sizes[q];
      if (index < total) return { q: q + 1, p: index - (total - sizes[q]) + 1 };
    }
    return { q: 4, p: 1 };
  }
  // the custom fiscal year that is running today
  function fiscalStart(day, month) {
    var m = MONTH_NAMES.indexOf(month), now = new Date();
    var start = new Date(now.getFullYear(), m, day);
    if (start > now) start = new Date(now.getFullYear() - 1, m, day);
    return start;
  }
  function buildPeriods() {
    var f = formatById(cfg.format), weeks = periodWeeks(f), start = fiscalStart(cfg.day, cfg.startMonth);
    var list = [], cur = new Date(start);
    $.each(weeks, function (i, w) {
      var s = new Date(cur), e = new Date(cur);
      e.setDate(e.getDate() + w * 7 - 1);
      list.push({ n: i + 1, start: s, end: e, qp: quarterOf(f, i) });
      cur.setDate(cur.getDate() + w * 7);
    });
    var year = cfg.display === "end" ? list[list.length - 1].end.getFullYear() : start.getFullYear();
    return { list: list, year: year };
  }
  function periodName(p, year) {
    return cfg.period === "Number by Quarter" ? "Q" + p.qp.q + " P" + p.qp.p + " " + year : "P" + p.n + " " + year;
  }

  // ---- the summary ----
  function drawFiscalView() {
    var s = data.settings;
    var custom = s.fiscal_type === "custom";
    $("#fv_type").text(custom ? "Custom Fiscal Year" : "Standard Fiscal Year");
    $(".fv_custom").toggle(custom);
    $(".fv_standard").toggle(!custom);
    $("#fv_month").text(s.fiscal_month || "");
    $("#fv_format").text(s.fiscal_format || "");
    $("#fv_start").text(s.fiscal_start_day + " " + s.fiscal_start_month);
    $("#fv_display").text(s.fiscal_display === "end" ? "Ending Year" : "Starting Year");
    $("#fv_period").text(s.fiscal_period_display || "");
    $("#fv_by").text(s.fiscal_set_by ? s.fiscal_set_by + " (" + formatDay(s.fiscal_set_at) + ")" : "-");
    $("#fiscal_view").prop("hidden", false);
    $("#fiscal_form").prop("hidden", true);
  }

  // ---- the form ----
  fillSelect($("#fy_month"), MONTH_NAMES);
  fillSelect($("#fy_smonth"), MONTH_NAMES);
  $.each(FISCAL_FORMATS, function (i, f) { $("#fy_format").append($("<option></option>").val(f.id).text(f.id)); });

  function maxDay() { return new Date(2023, MONTH_NAMES.indexOf(cfg.startMonth) + 1, 0).getDate(); }
  function fillDays() {
    var $day = $("#fy_day").empty();
    for (var n = 1; n <= maxDay(); n++) $day.append($("<option></option>").val(n).text(n));
    $day.val(cfg.day);
  }
  // the Save button only works when something changed
  function fiscalChanged() { $("#fy_save").prop("disabled", JSON.stringify(cfg) === cfgStart); }

  // shows the parts for Standard / Custom and refreshes the texts that depend on the choices
  function drawFiscalForm() {
    var custom = cfg.type === "custom";
    $("#fy_standard").prop("hidden", custom);
    $("#fy_custom").prop("hidden", !custom);
    $("#fy_cal").prop("hidden", !custom);
    if (!custom) return;
    var f = formatById(cfg.format);
    $("#fy_format_title").text(f.title);
    var $lines = $("#fy_format_lines").empty();
    $.each(f.lines, function (i, line) { $lines.append("<br>").append(document.createTextNode(line)); });
    $("#fy_note_format").text(cfg.format);

    // preview of the period names, one line per quarter
    var pr = buildPeriods();
    var names = $.map(pr.list, function (p) { return periodName(p, pr.year); });
    var $preview = $("#fy_preview").empty(), at = 0;
    $.each(f.quarters || [3, 3, 3, 3], function (i, n) {
      $preview.append("<br>").append(document.createTextNode(names.slice(at, at + n).join(", ")));
      at += n;
    });
  }

  function openFiscalForm() {
    var s = data.settings;
    cfg = {
      type: s.fiscal_type, month: s.fiscal_month, format: s.fiscal_format, day: +s.fiscal_start_day, startMonth: s.fiscal_start_month,
      display: s.fiscal_display, period: s.fiscal_period_display, surplus: +s.fiscal_surplus === 1
    };
    cfgStart = JSON.stringify(cfg);
    $("input[name=fytype]").prop("checked", false).filter("[value='" + cfg.type + "']").prop("checked", true);
    $("#fy_month").val(cfg.month);
    $("#fy_format").val(cfg.format);
    $("#fy_smonth").val(cfg.startMonth);
    fillDays();
    $("input[name=fydisp]").prop("checked", false).filter("[value='" + cfg.display + "']").prop("checked", true);
    $("#fy_period").val(cfg.period);
    $("#fy_surplus").prop("checked", cfg.surplus);
    drawFiscalForm();
    fiscalChanged();
    $("#fiscal_view").prop("hidden", true);
    $("#fiscal_form").prop("hidden", false);
  }
  $("#fy_manage").on("click", openFiscalForm);
  $("#fy_cancel").on("click", drawFiscalView);

  // every control writes into cfg, then the form redraws
  $("input[name=fytype]").on("change", function () { cfg.type = this.value; drawFiscalForm(); fiscalChanged(); });
  $("#fy_month").on("change", function () { cfg.month = this.value; fiscalChanged(); });
  $("#fy_format").on("change", function () { cfg.format = this.value; drawFiscalForm(); fiscalChanged(); });
  $("#fy_day").on("change", function () { cfg.day = +this.value; drawFiscalForm(); fiscalChanged(); });
  $("#fy_smonth").on("change", function () {
    cfg.startMonth = this.value;
    if (cfg.day > maxDay()) cfg.day = maxDay();
    fillDays();
    drawFiscalForm();
    fiscalChanged();
  });
  $("input[name=fydisp]").on("change", function () { cfg.display = this.value; drawFiscalForm(); fiscalChanged(); });
  $("#fy_period").on("change", function () { cfg.period = this.value; drawFiscalForm(); fiscalChanged(); });
  $("#fy_surplus").on("change", function () { cfg.surplus = this.checked; fiscalChanged(); });

  // ---- preview in calendar ----
  $("#fy_cal").on("click", function () {
    var pr = buildPeriods();
    var $body = $("#cal_rows").empty(), lastQuarter = 0;
    $.each(pr.list, function (i, p) {
      if (p.qp.q !== lastQuarter) {
        lastQuarter = p.qp.q;
        $("<tr class='q'><td colspan='3'></td></tr>").find("td").text("Quarter " + p.qp.q).end().appendTo($body);
      }
      var $tr = $("<tr><td></td><td></td><td></td></tr>");
      $tr.children().eq(0).text(periodName(p, pr.year));
      $tr.children().eq(1).text(formatDay(p.start));
      $tr.children().eq(2).text(formatDay(p.end));
      $body.append($tr);
    });
    $("#cal_title").text("Fiscal year " + pr.year + " in " + cfg.format + " format");
    $("#cal_modal").prop("hidden", false);
  });
  $("#cal_close").on("click", function () { $("#cal_modal").prop("hidden", true); });

  // ---- save ----
  $("#fy_save").on("click", function () {
    var payload = cfg.type === "standard" ? { type: "standard", month: cfg.month } :
      { type: "custom", format: cfg.format, day: cfg.day, start_month: cfg.startMonth, display: cfg.display, period: cfg.period, surplus: cfg.surplus };
    var $button = $(this).prop("disabled", true);
    callApi("fiscal_save", payload, "POST").then(function () {
      showToast("Fiscal year updated");
      return loadOrg().then(drawFiscalView);
    }, function () { $button.prop("disabled", false); });
  });


  /* ==========================================================
     8. ROUTING AND START-UP
     ========================================================== */

  // the address bar decides the tab: #details or #fiscal
  function route() {
    closePopups();
    $("#company_drawer, #hours_drawer, .modal_wrap").prop("hidden", true);
    var fiscal = location.hash === "#fiscal";
    $("#tab_details").toggleClass("on", !fiscal);
    $("#tab_fiscal").toggleClass("on", fiscal);
    document.title = (fiscal ? "Fiscal Year" : "Organization Details") + " - Zoho FSM";
    $("#details_view").prop("hidden", fiscal);
    $("#fiscal_view, #fiscal_form").prop("hidden", true);
    if (fiscal) drawFiscalView(); else drawDetails();
  }
  $(window).on("hashchange", route);

  // the loader stays at least 2.4 seconds so the van animation can finish
  var loaderStart = Date.now();
  function hideLoader() {
    var wait = Math.max(0, 2400 - (Date.now() - loaderStart));
    setTimeout(function () {
      $("#loader").addClass("fsm_ld_out");
      setTimeout(function () { $("#loader").remove(); }, 200);
    }, wait);
  }

  // who is signed in -> load the organization -> show the tab
  callApi("me", {}, "GET").then(function (res) {
    user = res.user;
    $("#u_name").text(user.full_name);
    $("#u_id").text("User Id: " + user.id);
    $("#u_business").text(user.business_name || "My Business");
    $("#u_email").text(user.email);
    showUserEverywhere();
    return loadOrg();
  }).then(function () {
    route();
    hideLoader();
  }, hideLoader);

});
