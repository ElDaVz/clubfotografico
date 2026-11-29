# Club Fotográfico Quetzaltenango

A planned platform for Club Fotográfico Quetzaltenango, Guatemala: monthly photography competitions, mobile judging, division standings, annual awards, and a public winners gallery.

## Current state

This repository contains the specification-driven foundation and documentation CI. The application, authentication, hosting, and production deployment are not implemented.

Start with the [contributor guide](AGENTS.md), [architecture](architecture.md), and [specification index](specs/README.md). Confirmed requirements and open decisions are separated inside each specification.

## Local validation

Python 3.11 or newer and Git are sufficient for the current checks. No third-party Python dependencies are required.

```sh
python3 scripts/check_docs.py
python3 -m unittest discover -s scripts/tests -v
git diff --check
```

Application setup and commands will be added with the application scaffold. Do not treat passing documentation checks as evidence that application or deployment behavior has been tested.

## Collaboration

The intended remote is `https://github.com/ElDaVz/clubfotografico.git`. Foundation work starts on `main`, in single-task commits. Subsequent features use branches and pull requests under the [delivery rules](specs/delivery.md).
