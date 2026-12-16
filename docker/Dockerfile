FROM php:8.3-apache
RUN docker-php-ext-install mysqli \
 && sed -ri 's/AllowOverride None/AllowOverride All/' /etc/apache2/apache2.conf \
 && printf "upload_max_filesize=20M\npost_max_size=25M\ndate.timezone=Asia/Kolkata\n" > /usr/local/etc/php/conf.d/zoho_fsm.ini
