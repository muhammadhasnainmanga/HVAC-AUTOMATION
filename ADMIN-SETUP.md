# Admin setup

The site reads content and inquiries from Neon. It does not create or modify database tables at startup.

1. Keep `DATABASE_URL` in the server's environment (or local `.env`). Never expose it in client code or commit it.
2. Open the Neon SQL Editor and run [`admin-setup.sql`](./admin-setup.sql) once. The script creates the admin, content, asset, session, and inquiry-status tables. It also includes the existing inquiry table as `CREATE TABLE IF NOT EXISTS` for fresh databases.
3. Start the site with `npm start` and open `/admin/login`.
4. Sign in as `Admin` with `admin123`, then change the password in **Password**. A new password must be at least 12 characters.

The **Page content** area lets the admin edit visible text, page titles and descriptions, image descriptions, form labels, and images page by page. The editor can add paragraphs and images to page sections, remove uploaded blocks, hide existing images, and restore original content. Header and footer changes are shared across pages. **Contact settings** changes the business number used in call and WhatsApp links. **Form responses** shows submitted inquiries and lets the admin track status and internal notes.

Images are resized and converted to WebP on upload, then stored in Neon. The maximum input file size is 5 MB. The admin login uses a salted scrypt hash, hashed session tokens, HTTP-only cookies, CSRF protection for changes, and sign-in rate limiting.

If the SQL has not yet been run, the public pages continue showing their built-in content. Admin changes become available after the tables exist.
