<h1 align="center">Penny for your thoughts</h1>

<h3 align="center">Say the idea. Penny grows it into a tree, then builds it.</h3>

Penny for your thoughts is a free, open source desktop app for macOS, Linux and Windows. You explain what you want to build, by typing or by speaking, and Penny files it into a tree: the change it makes in the world, the secret others miss, who badly wants it, the requirements with a reason and an owner for each, the parts, and the pieces that become tasks. A first mate hands each piece to a crewmate, an AI agent that works on it in its own copy of your project, and the work comes back to you as cards.

Every branch of the tree goes through the same five steps, in order: question each requirement, delete every part you can, simplify, speed up, and only then automate. If you add back less than a tenth of what you deleted, Penny warns that you probably did not delete enough.

Penny is built on [Infinitary](https://github.com/infinitary-labs/infinitary-apps), an MIT-licensed app by Infinitary Labs, Inc., and pulls in Infinitary's changes every week. Penny is not made or endorsed by Infinitary Labs.

## Status

Early. The app builds and runs from source; there are no downloads yet. The idea tree is the first feature being built on top of Infinitary.

## Build from source

```sh
git clone https://github.com/picturesuo/penny.git
cd penny
pnpm install
pnpm build
pnpm start
```

You need Node 24, pnpm 11 and, for Claude, your own copy of Claude Code. Penny keeps its own saved data, apart from any Infinitary you have installed. To run on throwaway data instead, set `INFINITARY_USER_DATA_DIR` to an empty folder.

## What leaves your computer

Your work goes to the model provider you chose, and to GitHub or GitLab for a project that lives there. Penny sends no usage events and no reports, to Infinitary Labs or anyone else. [Privacy](penny/docs-site/pages/privacy.md) lists everything that leaves, and where it goes.

## Contributing

Anyone can add to Penny. [CONTRIBUTING.md](CONTRIBUTING.md) says how an issue or pull request is answered, and covers the [Contributor License Agreement](CLA.md) you accept with one reply. [AGENTS.md](AGENTS.md) is how the code is worked on, for people and AI agents alike, and [STRATEGY.md](STRATEGY.md) is where Penny is going.

## License

MIT. Penny keeps Infinitary's [license](LICENSE) and [NOTICE](NOTICE), which name Infinitary Labs, Inc. and every separately licensed part.
