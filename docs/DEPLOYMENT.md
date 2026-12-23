# Deployment

## GitHub Pages target

The project is configured to build with Vite and publish the `dist/` directory through GitHub Actions.

Expected project-site URL:

`https://kerwinh-coder.github.io/fgo-arena/`

The Vite base path is configured as `/fgo-arena/`; do not remove it while using the GitHub project-site URL.

## Repository visibility and plan requirement

The repository was observed as **private** when this deployment setup was prepared.

GitHub Pages is available:
- On GitHub Free: for public repositories.
- On GitHub Pro and eligible organization plans: for public and private repositories.

A Pages site is public to visitors even when its source repository is private. Making this repository public would expose all source files and commit history. This project does not change repository visibility automatically.

Official documentation:
- https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- https://docs.github.com/en/get-started/learning-about-github/githubs-plans

## Workflow

`.github/workflows/ci.yml`:
1. Installs Node dependencies.
2. Runs `npm run build`.
3. Uploads `dist/` as the Pages artifact.
4. Deploys the artifact with the official Pages deployment actions.

Pull requests run the build but do not deploy. Pushes to `main` and manual workflow dispatches are configured to deploy.

## Activation checklist

- [ ] Confirm the repository plan supports Pages for a private repository, or consciously change repository visibility to public.
- [ ] In repository Settings → Pages, ensure the publishing source is GitHub Actions if GitHub asks for an initial source selection.
- [ ] Open Actions and confirm the **Build and deploy GitHub Pages** workflow completes.
- [ ] Visit the project-site URL above and verify card selection, deployment, AI response, NP, restart, and mobile layout.

## Alternative

If the repository must remain private and the account plan does not include private-repository Pages, use a static hosting provider that supports private GitHub repositories, such as Cloudflare Pages. This still only hosts the frontend; online multiplayer later needs a separate server.
