# Finish the Lyric

A party game for people who sing in the car. You sing the first part of a line, hand over the mic,
and your friend has to finish it while the music keeps playing.

![The answer screen: the host's line in white, the rest of the lyric in orange](docs/screenshot.jpg)

## Where it comes from

This app is inspired by [Myles (@onairmyles)](https://www.instagram.com/onairmyles/reels/), a guy from New York
who walks up to random people on the street, sings the first part of a lyric and asks them to finish it.

He sings *"I can be your hero, baby..."* and a complete stranger sings along.

It is so awesome that I decided to play it with my friends, so I made this app for it.
It is a fan project and is not affiliated with Myles.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer. There is nothing else to install.

    git clone https://github.com/serghey-rodin/ftl.git
    cd ftl
    npm start

Then open http://localhost:3000. If that port is busy, use `PORT=3001 npm start`.

The app runs only on your computer. It works best connected to a TV and some loud speakers.

## Build your track list

Each song needs two audio files:

- **Instrumental**, which plays while people are guessing
- **Original**, which plays as the reward after the answer

I use YouTube to find songs: I look for a karaoke version and a normal version of each one.
No music is included here, so use recordings you have the right to use.

Press **Add a track** and fill in your line, the answer and the two files. To set where each file starts, play it
in the editor and press **Use player position** just before your line. **Test start** plays from that point.
You can also add a cover photo, which is shown dimmed in the background. It is visible while people are guessing,
so pick one that doesn't give the song away.

### Songs to start with

Myles' videos are of course the best source of ideas. I can also recommend:

| Song | You sing |
| --- | --- |
| Britney Spears - Baby One More Time | *My loneliness...* |
| Tommy Cash - Espresso Macchiato | *Mi amore...* |
| Backstreet Boys - Show Me The Meaning Of Being Lonely | *Show me the meaning...* |
| Queen - Don't Stop Me Now | *Don't stop me...* |

## Play

1. Press **Space** to start the music and sing your line.
2. Hand over the mic.
3. Wrong answer? Press **Space** to stop, pass the mic to the next player, and press **Space** to start again.
4. Got it? Press **Enter** to show the lyric and play the original. Sing along!
5. Press **Enter** for the next song.

| Key | While guessing | After the answer |
| --- | --- | --- |
| Space | Start, stop, start again from the beginning | Pause / continue |
| Enter | Show the answer and play the original | Next song |
| R | | Replay the original |

You are the judge: the app doesn't listen to the singing.

Good to know:

- Drag tracks, or use the arrows, to set the order.
- For a short game, press **Turn all off**, then turn on the songs you want.
- The track list shows only your line, not the artist or title, so it is safe to show on a TV.
- If you leave a game halfway, press **Continue from song N** to pick it up again.

## Your data

Everything you add stays in the `data` folder on your computer: `tracks.json`, `audio` and `covers`.
Git ignores that folder, so back it up yourself.

## License

[Apache 2.0](LICENSE)
