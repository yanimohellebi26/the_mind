# The Mind — Networked Cooperative Card Game with a Robot Player

## Description

A networked implementation of The Mind, a cooperative card game where players must play their numbered
cards in ascending order without talking: the only signal is how long each player waits before playing.
The C server hosts two players; a human plays from the terminal, and a robot player with an SDL2 window
asks an XGBoost model how many seconds to wait before playing its smallest card.

## What it brings

The game is a good systems-programming exercise: TCP sockets, one thread per player, and a mutex plus a
condition variable so that the server judges a round only once every card has been played. The robot
adds a hybrid C/Python component: the C client calls the Python model through the embedded interpreter.

## How it works

The server deals the cards, relays each played card to the other player, checks the ascending order at
the end of each round, and writes per-game statistics (rounds won, card that caused the loss, reaction
time), a leaderboard and a LaTeX report. The robot's model is an XGBoost regressor trained on simulated
games. From the waits it has observed, it estimates the other player's pace (seconds per point of gap
between cards), and the robot waits that pace times its own gap. If the other player plays first, the
robot wakes up and decides again.

Against simulated partners of unknown pace (20,000 games), the robot wins 38.0% of games, versus 11.6%
for a fixed rule of one second per point. A running average of the observed pace does as well (38.3%), and
no human game was used for training or measurement.

A TypeScript and three.js version in `web/` seats you across the table from the same robot, driven by a table of
the model's decisions. It adds the lives, stars and rewards of the board game, over eight rounds:
<https://the-mind-maree.vercel.app>.

## Status

Playable: browser version, server, console client and robot client. Regression tests cover the server
rules, the model, the simulation, the browser version and complete games against the real server.

## Tech Stack

`C` · `TCP sockets` · `pthreads` · `SDL2` · `Python C API` · `Python` · `XGBoost` · `scikit-learn` · `TypeScript` · `three.js` · `Vite` · `gnuplot` · `LaTeX`
