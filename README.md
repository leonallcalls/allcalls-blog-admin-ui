# AllCalls Article Studio

[Open the static demo](https://leonallcalls.github.io/allcalls-blog-admin-ui/)

A browser-only editorial sandbox. Use sample content. Drafts and selected files stay in the current browser profile. Other apps on the same origin share browser storage, so keep confidential material out of the demo. Images linked by URL are requested from their host.

1. Open one of the 39 sample articles or choose **New article**.
2. Edit a headline, body or cover. Switch between **Write** and **Preview** with Command or Control + Enter. Choose **Phone view** to check a narrow screen.
3. Use the initials in the top right to try the editor and admin roles. Submit a draft, switch back to admin on the same device and review it.
4. Save an HTML proof. No changes go to a server. The demo has no login, shared queue, email delivery or publishing privileges.

Serve the root over HTTP on localhost or HTTPS on GitHub Pages. No install or build is needed. Relative paths support deployment under a project prefix. The browser embeds the article’s local images in the exported HTML on demand.
