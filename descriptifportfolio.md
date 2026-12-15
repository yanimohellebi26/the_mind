# The Mind — Networked Cooperative Card Game with a Robot Player

## Tagline
Networked C implementation of the cooperative card game "The Mind", with a robot player that asks an XGBoost model how long to wait before playing.

## Description
A multi-threaded TCP server in C hosts two players: a terminal client for humans and a robot client with an SDL2 window. The robot calls a Python XGBoost model through the embedded Python interpreter to choose its wait time. The server collects per-game statistics and produces a leaderboard and a LaTeX report.

## Motivation
A systems-programming exercise (sockets, threads, synchronization) combined with a first attempt at teaching a machine the timing that human players rely on.

## Tech Stack
- **Server/Clients**: C, TCP sockets, pthreads, mutexes and condition variable, SDL2 / SDL_ttf
- **Robot model**: Python C API, Python, XGBoost, scikit-learn, pandas, joblib
- **Build and tests**: Makefile, C unit tests, pytest (including complete games against the real server)
- **Reporting**: gnuplot, LaTeX

## Key Features
- One thread per player; the last thread to finish a round judges the card order and wakes the others
- Hand-written text/binary protocol over TCP
- Robot client: smallest card first, wait time predicted by an XGBoost regressor (inputs: smallest card, last card played, number of players)
- Training data from 10,000 simulated games; wait times in that simulation are random, so the model learns an average delay (documented limitation)
- Per-game statistics, leaderboard and LaTeX report

## Skills Demonstrated
- Systems programming in C (sockets, threads, synchronization)
- Embedding Python in a C program
- Training and serving a small ML model
- End-to-end testing of a networked program

## Category
`Systems Programming` · `Networking` · `Game` · `C` · `Machine Learning`

## Status
Playable; covered by regression tests

## Links
- GitHub: https://github.com/yanimohellebi26/the_mind
