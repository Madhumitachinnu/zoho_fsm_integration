# Run Zoho FSM locally with Docker

```
docker compose -p zoho_fsm up -d --build
```

- App: http://localhost:8080/zoho_fsm/Web/SignUp/signup.html
- Mail inbox (signup codes, reset links): http://localhost:8025
- MySQL: localhost:3307, user `root`, no password, database `zoho_fsm`

Stop: `docker compose -p zoho_fsm down` (add `-v` to wipe the database).

## Test account used while testing

- Email: tester@zoho-fsm.local
- Password: Tester@123
- Phone: 9876543210
