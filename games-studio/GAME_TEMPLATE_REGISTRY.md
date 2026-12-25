# Game template registry

The [content registry](lib/schema.ts) selects compatible modes. The [engine](lib/engine.ts) generates a fresh challenge for each run. A checked mode received generator and grading tests plus browser interaction coverage. The 27 entries include mechanics sharing a renderer. Assessments should use unassisted quiz modes.

| ID | Requested template | Runtime key | Test coverage and behavior |
|---|---|---|---|
| 1 | Match Up | match | Engine + Chromium. Select a prompt and its pair. Distinct answers. |
| 2 | Memory Game | memory | Engine + Chromium. Concealed choices, two columns. Each prompt is scored once. |
| 3 | Spin the Wheel | wheel | Engine + Chromium. Wheel selects the next shuffled question. |
| 4 | Open the Box | boxes | Engine + Chromium. Choose an unopened number. |
| 5 | Flashcards | cards | Engine + Chromium. Flip to study then select the answer. Practice only. |
| 6 | Multiple Choice Quiz | quiz | Engine + Chromium. Distractors supplied by the author or other questions. |
| 7 | True or False | truth | Engine + Chromium. Accept or reject the proposed pairing. |
| 8 | Group Sort | groups | Engine + Chromium. At least two labelled groups. Tap to sort. |
| 9 | Crossword | cross | Engine + Chromium. Connected grid for 2–10 intersecting words. Type the entire answer. |
| 10 | Word Search | search | Engine + Chromium. Select endpoints in a generated horizontal or vertical grid. |
| 11 | Missing Letter | missing | Engine + Chromium. Supply a missing grapheme from options. |
| 12 | Missing Word | blanks | Engine + Chromium. Choose the missing word of a multi-word answer. |
| 13 | Unjumble | — | Pending implementation and tests. |
| 14 | Sentence Builder | sentence | Engine + Chromium. Reassemble the words in order. |
| 15 | Image Matching | picture | Engine + Chromium. Each question needs image media. Pick a label. |
| 16 | Image Sequencing | — | Pending implementation and tests. |
| 17 | Balloon Pop | balloon | Engine + Chromium. Pick a floating choice. Reduced motion supported. |
| 18 | Whack-a-Mole | — | Pending implementation and tests. |
| 19 | Maze Chase | — | Pending implementation and tests. |
| 20 | Airplane | — | Pending implementation and tests. |
| 21 | Random Cards | random | Engine + Chromium. Random study cards share the flip interaction with flashcards. |
| 22 | Find the Match | — | Pending implementation and tests. |
| 23 | Complete the Sentence | finish | Engine + Chromium. Type the final word of the sentence. |
| 24 | Drag and Drop | drag | Engine + Chromium. Drag one choice to the target, or tap. |
| 25 | Hangman Alternative | — | Pending implementation and tests. |
| 26 | Anagram | spell | Engine + Chromium. Reorder grapheme tiles, retaining vowel marks. |
| 27 | Picture Puzzle | — | Pending implementation and tests. |
| 28 | Listening Quiz | — | Pending implementation and tests. |
| 29 | Dictation | write | Engine + Chromium. Each question needs an audio clip. Type the response. |
| 30 | Listen and Choose | listen | Engine + Chromium. Each question needs an audio clip. Pick a word. |
| 31 | Car Race | race | Engine + Chromium. Phaser draws Arabic and a car advancing by answered items. Points reflect correctness. |
| 32 | Train Race | — | Pending implementation and tests. |
| 33 | Space Adventure | — | Pending implementation and tests. |
| 34 | Treasure Hunt | — | Pending implementation and tests. |
| 35 | Jungle Adventure | — | Pending implementation and tests. |
| 36 | Underwater Adventure | — | Pending implementation and tests. |
| 37 | Platform Jumping | — | Pending implementation and tests. |
| 38 | Fishing Game | — | Pending implementation and tests. |
| 39 | Basketball Quiz | — | Pending implementation and tests. |
| 40 | Football Quiz | — | Pending implementation and tests. |
| 41 | Rocket Challenge | — | Pending implementation and tests. |
| 42 | Castle Adventure | — | Pending implementation and tests. |
| 43 | Farm Adventure | — | Pending implementation and tests. |
| 44 | Island Explorer | — | Pending implementation and tests. |
| 45 | Educational Runner | — | Pending implementation and tests. |
| 46 | Live Quiz | live | Engine + Chromium. Individual ranking and host-controlled rounds. |
| 47 | Team Quiz | team | Engine + Chromium. Two balanced-by-count teams at join. Teacher can switch players. |
| 48 | Fastest Answer | fast | Engine + Chromium. Only the first correct answer receives points. Order follows server commits. |
| 49 | Team Race | relay | Engine + Chromium. Progress bars compare each team’s share of earned points. |
| 50 | Multiplayer Car Race | — | Pending implementation and tests. |
| 51 | Draw and Guess | — | Pending implementation and tests. |
| 52 | Multiplayer Memory | — | Pending implementation and tests. |
| 53 | Multiplayer Maze | — | Pending implementation and tests. |
| 54 | Word Battle | battle | Engine + Chromium. Typed answers in a timed live round. |
| 55 | Vocabulary Championship | — | Pending implementation and tests. |
| 56 | Tic-Tac-Toe Quiz | — | Pending implementation and tests. |
| 57 | Team Wheel | — | Pending implementation and tests. |
| 58 | Team Treasure Hunt | — | Pending implementation and tests. |
| 59 | Classroom Tournament | — | Pending implementation and tests. |
| 60 | Cooperative Puzzle | — | Pending implementation and tests. |
