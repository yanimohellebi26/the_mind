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
time), a leaderboard and a LaTeX report. The robot's model is an XGBoost regressor trained on 10,000
simulated games; its inputs are the robot's smallest card, the last card played and the number of
players. In that simulation the wait time is drawn at random (uniform between 1 and 15 s), so the model
can only learn an average delay: learning the real timing would need recorded human games or a simulated
reference strategy.

## Status

Playable: server, console client and robot client. Regression tests cover the server rules, the model
interface, the training-data generator and complete games against the real server.

## Tech Stack

`C` · `TCP sockets` · `pthreads` · `SDL2` · `Python C API` · `Python` · `XGBoost` · `scikit-learn` · `gnuplot` · `LaTeX`
