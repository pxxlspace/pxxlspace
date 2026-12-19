# Deploy to Pxxl

GitHub Action that deploys a project to [Pxxl](https://pxxl.app), waits until it's live and outputs its URL.

```yaml
- uses: actions/checkout@v4
- id: pxxl
  uses: pxxlspace/pxxlspace/actions/deploy@main
  with:
    token: ${{ secrets.PXXL_TOKEN }}   # an agent token for the project
    project-id: proj_xxxxxxxxxxxxxxxxxxxx
- run: echo "${{ steps.pxxl.outputs.url }}"
```

Inputs: `token` (required), `project-id` (or `projectId` in `pxxl.toml`), `mode` (`auto`, `redeploy`, `upload`),
`working-directory`, `wait`, `timeout-minutes`, `message`.
Outputs: `deployment-id`, `status`, `url`, `project-id`.

Full guide: https://docs.pxxl.app/deploy/github-actions

No dependencies: `index.mjs` runs on the runner's Node 20. Tests: `node --test actions/deploy/index.test.mjs`.

## Marketplace

GitHub lists an action on the Marketplace only from the root of its own public repository.
`./export.sh <dir>` writes that repository's files (action.yml, index.mjs, README, LICENSE) into `<dir>`.
