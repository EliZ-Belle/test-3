Netlify Publish Folder (Frontend)
=================================

Deploy THIS folder to Netlify via Drag & Drop OR set it as the Publish directory.

Why:
- Netlify can host the HTML/CSS/JS pages.
- Netlify cannot run your Express server (server.js) as a normal backend.
- Your app needs /api/* endpoints, so you must deploy the backend to a Node host
  (Render / Railway / Fly.io / etc.) and then proxy /api/* through Netlify.

Quick steps:
1) Deploy this folder to Netlify.
2) Deploy the backend (the Node/Express project) to Render/Railway.
3) Edit the _redirects file:
     Replace BACKEND_URL with your backend URL, e.g.
     https://your-app.onrender.com

   Example line:
     /api/*   https://your-app.onrender.com/api/:splat   200

4) Re-deploy on Netlify (drag & drop again or push to git).

If your backend uses cookies/sessions:
- Use the Netlify proxy route above so the browser thinks it’s same-site.
- Also set CORS + cookie settings appropriately on the backend.
