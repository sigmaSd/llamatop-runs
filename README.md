# llamatop runs

**What runs well on your card?** llama.cpp setups people measured with
[llamatop](https://github.com/sigmaSd/llamatop), all with its own speed test: the model, its settings, the card, the speed.

**[Search them](https://sigmasd.github.io/llamatop-runs/)**

![The site: four setups on an RX 7600 XT, fastest first, one open](docs/site.jpg)

## What it does

- **Whole setups**: the quant, the drafter, the flags and the llama.cpp build, not only a speed.
- **Compare** every quant of a model on your card, whoever made it and whatever ran it, in one graph.
- **Reproducible**: each run names its exact build, by tag or commit, with a link to its code.
- **Search** by model, card, card memory, flag or bench, fastest first at writing, rewriting a file, or reading.
- **Use one**: copy its link into llamatop (New → From a shared run) and it sets up the same run with your copy of the
  model.
- **Add yours**: in llamatop, Measure a run, then Share. A form opens here with exactly what's sent; a bot checks it
  and adds it.

Only settings that tune speed and memory get in: no paths, no keys, nothing that opens a server
([what a record holds](src/record.ts)). To have a run of yours taken down, open an issue.

## Build

Node 24, nothing to install: `node --test tests/*.test.ts`, `node tools/build.ts` (the site, in `dist/`).

## License

The code: [GPL-3.0-or-later](LICENSE). The runs in `runs/`: [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
