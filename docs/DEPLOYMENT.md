# Deployment

## GitHub Pages target

The project is configured to build with Vite and publish the `dist/` directory through GitHub Actions.

Expected project-site URL:

`https://kerwinh-coder.github.io/fgo-arena/`

The Vite base path is configured as `/fgo-arena/`; do not remove it while using the GitHub project-site URL.

## Repository visibility and plan requirement

The repository is now **public**, so GitHub Free can host this project with GitHub Pages.

GitHub Pages is available:
- On GitHub Free: for public repositories.
- On GitHub Pro and eligible organization plans: for public and private repositories.

The repository is public and its source code and commit history are visible to visitors.

Official documentation:
- https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- https://docs.github.com/en/get-started/learning-about-github/githubs-plans

## Workflow

`.github/workflows/ci.yml`:
1. Installs Node dependencies.
2. Runs `npm run build` and `npm test`.
3. Uploads `dist/` as the Pages artifact.
4. Deploys the artifact with the official Pages deployment action. The workflow deliberately does not attempt to create or enable the Pages site because the GitHub Actions token cannot perform that repository-administration operation.

Pull requests run the build but do not deploy. Pushes to `main` and manual workflow dispatches are configured to deploy.

## Activation checklist

- [ ] In repository Settings → Pages → Build and deployment, set **Source** to **GitHub Actions** (one-time repository-owner action).
- [ ] Open Actions and confirm the **Build and deploy GitHub Pages** workflow completes.
- [ ] Visit the project-site URL above and verify card selection, deployment, AI response, NP, restart, and mobile layout.
## Alternative

If the repository must remain private and the account plan does not include private-repository Pages, use a static hosting provider that supports private GitHub repositories, such as Cloudflare Pages. This still only hosts the frontend; online multiplayer later needs a separate server.
