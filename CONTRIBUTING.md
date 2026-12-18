# Contributing

Use Node.js 22.23.4 or newer and pnpm 12.29.0 for workspace development. Read [AGENTS.md](AGENTS.md) before changing code.

## Local setup

```sh
pnpm install --frozen-lockfile
pnpm hooks:install
pnpm build
pnpm test
```

Run the documentation website locally:

```sh
pnpm dev:website
```

## Before opening a pull request

```sh
pnpm verify
```

Use `pnpm commit` for Conventional Commits. All four publishable packages share one fixed release version under `quality release`.
