---
name: game-quality
description: Quality rules for games in the browser, Unity, Unreal, Godot or any other engine, covering controls, game feel, difficulty, art, sound and overused AI game patterns. Load before designing, building or reviewing a game.
---

# Game quality

## Fun first

A game is good when the basic action feels good with everything else stripped away. Get moving, jumping, shooting, matching or placing to feel right in an empty test level before adding content.

Settle these before building:

- **The verb:** the one thing the player does most, and why it is satisfying
- **The twist:** one rule that makes this game different from the obvious version of its genre
- **The tension:** what the player wants, what stands in the way, and the interesting choice between two good options
- **The loop:** what happens in 10 seconds, in 2 minutes, and what makes someone play again
- **The world:** one clear mood shared by art, sound and words

## Overused AI game patterns

- A plain clone of Snake, Flappy Bird, Breakout or a space shooter with no twist of its own
- Colored rectangles and circles left in as final art
- Neon grid on black, or emoji as characters
- A title screen with a glowing name, one Start button and a list of controls
- Difficulty that only makes everything faster
- Random spawning with no patterns to learn
- Score as the only goal, with nothing to discover or decide
- Power-ups that are only "faster", "bigger" or "shield"
- "Game Over" text with no reason to try again

Simple shapes are fine when they are a real style: a chosen palette, consistent proportions, and life in how they move. The user's own requests always win over this list.

## Game feel

- Input responds on the very next frame. Nothing blocks the controls without a reason.
- Every important action gets a reaction in at least two ways, such as movement, sound, particles, a brief pause or a small camera kick. Match the size to the importance.
- Movement has acceleration and weight that suit the character.
- Platformers forgive: a short grace period after leaving a ledge, a remembered early jump press, and jump height that follows how long the button is held.
- The player can always tell what hurt them, and that it was fair.
- Hit areas are slightly generous to the player and slightly strict on enemies.

## Learning and difficulty

- Playing within 5 seconds. Teach by doing, not with a wall of text.
- Bring in one new idea at a time: somewhere safe first, then with pressure, then mixed with earlier ideas.
- Rise in waves, with short rests, not a straight line.
- Restart is instant, and losing shows how close the player came.

## It has to work

- Speed is the same at 30, 60 and 144 frames a second. Movement uses elapsed time, or physics runs at a fixed step.
- Holds a steady frame rate in the busiest moment, and memory doesn't keep growing.
- Pauses when the window loses focus. No stuck keys on return, and no giant jump after a pause.
- Can be won, lost and restarted repeatedly with nothing left over from the last run.
- No way to leave the level, get stuck, or score endlessly by standing still.
- Sound has a mute control, and browser audio starts after the first press.
- Browser games fit the window, don't scroll the page on arrow keys or space, and offer touch controls if phones are a target.
- Never relies on color alone. Flashing and heavy shake are avoided or can be turned off.

**Unity:** read input in Update and move physics bodies in FixedUpdate. Avoid creating objects or searching the scene every frame. Expose tuning values in the Inspector.

**Unreal:** avoid heavy work on Tick, use Enhanced Input, keep tuning values editable, and check a packaged build when you can, not only the editor.

## Quick self-test

1. Play for 60 seconds. Did you make at least three real decisions?
2. Turn off the score. Is it still enjoyable?
3. Play badly on purpose. Is losing clear, fair and quick to recover from?
4. Describe the game in one sentence without naming another game. Is there something new in it?
