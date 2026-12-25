# Reference and dependency review · 16 December 2026

Scope covers the 24 named repositories, plus the [H5P organization](https://github.com/h5p). Source trees, repository metadata, selected implementation files, available manifests and root license files were sampled. This is not a line-by-line review of the complete repositories or a legal clearance of bundled media. No reference app, H5P content package, illustration, sample level or sound file was imported. Links below point to the tree hashes used for inspection.

| Project and source tree | Evidence | Sampled concern | Product decision |
|---|---|---|---|
| [quizdock/quizdock](https://github.com/quizdock/quizdock/tree/4f26e58eaefb457a156274279bfd0b9568b28e87) | MIT · LICENSE | Progression steps and server deadlines | Study only |
| [Cereal38/rhova](https://github.com/Cereal38/rhova/tree/5499ec94ae99f8a36192918c6284e0300df3ac8d) | MIT · LICENSE | Client socket lifecycle and server split | Study only |
| [mawoka-myblock/ClassQuiz](https://github.com/mawoka-myblock/ClassQuiz/tree/99b530f53a85338375f0f43e7832294f985f63f9) | MPL-2.0 · LICENSE | Auth dependency and cache boundary | Exclude source from distribution |
| [joehomeskillet/Razzoozle](https://github.com/joehomeskillet/Razzoozle/tree/ee6e07c45d399a50bcb9eba51c6e5adac0162aed) | MIT · LICENSE | Generated game protocol and tool endpoints | Study only |
| [Praneeth16/opensource-kahoot](https://github.com/Praneeth16/opensource-kahoot/tree/bd7809b34c6eceab6e68005c443a3fda7af03711) | MIT · LICENSE | Host and participant selectors | Study only |
| [h5p/h5p-memory-game](https://github.com/h5p/h5p-memory-game/tree/359c27ea0858d6503223f7a25e188286a0561525) | Unresolved · manifest MIT | Card model and library upgrades | Hold for evidence and asset review |
| [h5p/h5p-drag-question](https://github.com/h5p/h5p-drag-question/tree/8747f4ce71e14b643ed1f3c8d321b0c5092781ef) | Unresolved · manifest MIT | Drag geometry and drop zones | Hold for evidence and asset review |
| [h5p/h5p-drag-text](https://github.com/h5p/h5p-drag-text/tree/086676c6bf47ef68339a92dab6ebbe67238b9536) | MIT · LICENSE.md · manifest MIT | Draggable text and slot ordering | Study only |
| [h5p/h5p-editor-drag-question](https://github.com/h5p/h5p-editor-drag-question/tree/eeeb0445c82d74b69c1302a05c65abd835126560) | Unresolved | Editor option dependencies | Hold for evidence and asset review |
| [jithin-space/h5p-find-the-words](https://github.com/jithin-space/h5p-find-the-words/tree/803e458276a24c1f31e3b2cd57d0fc0b9993bff0) | GPL-3.0 · LICENSE · manifest MIT | Grid generation and search timer | Conflicting metadata. Excluded. |
| [jithin-space/h5p-ImageSequencing](https://github.com/jithin-space/h5p-ImageSequencing/tree/d23c29b05a6f461aa86e0bec8f3ae2ac9f3166cf) | Unresolved · manifest MIT | Sequence validation and saved data migrations | Hold for evidence and asset review |
| [otacke/h5p-dictation](https://github.com/otacke/h5p-dictation/tree/3555d4a0c0930b9e561754e2d81b0191a09462f5) | MIT · LICENSE · manifest MIT | Dictation controls and playback | Study only |
| [phaserjs/phaser](https://github.com/phaserjs/phaser/tree/f23171b8caf432b53c2600fe4bfdb40a608ea08e) | MIT · LICENSE.md | Scene and game lifecycle | Phaser 3.90 via npm, separate version notice |
| [phaserjs/examples](https://github.com/phaserjs/examples/tree/2053b039d78d13e71168b3be589287e5631adfe7) | Unresolved | Example game and scene patterns | Hold for evidence and asset review |
| [pixijs/pixijs](https://github.com/pixijs/pixijs/tree/279e1bbe570ed75f24371425715f4ec175f4f69f) | MIT · LICENSE | Scene exports and renderer setup | Study only |
| [clauderic/dnd-kit](https://github.com/clauderic/dnd-kit/tree/083419fabb0f5933d8029289561c35c9b0a487b8) | MIT · LICENSE | Workspace organization and story tooling | Study only |
| [colyseus/colyseus](https://github.com/colyseus/colyseus/tree/f165c5ef59504f3cf2e6deed57ea61b3510d3cea) | MIT · LICENSE | Server Room and SDK reconnection boundary | Study only |
| [colyseus/tutorial-phaser](https://github.com/colyseus/tutorial-phaser/tree/53f77fc2ad63f5889bd3ab8ac3f63788ad342153) | Unresolved | Client inputs and synchronized positions | Hold for evidence and asset review |
| [supabase/realtime](https://github.com/supabase/realtime/tree/854771e07e7abd6eb2ae04df5257bc44e8069add) | Apache-2.0 · LICENSE | Presence and user channel message handling | Hosted service only |
| [socketio/socket.io](https://github.com/socketio/socket.io/tree/be68fad6bd041cf0d7d1a10062e8eb421bacf147) | MIT · LICENSE | Adapter subscriptions and broadcast fanout | Study only |
| [abhinavxd/Draw-and-guess-game](https://github.com/abhinavxd/Draw-and-guess-game/tree/b70e8584bcd750757b0b07b065c1ecd2a575f5aa) | MIT · LICENSE | Server and player socket events | Study only |
| [h5p/h5p-interactive-book](https://github.com/h5p/h5p-interactive-book/tree/b73c8f0b06e08ea7366b1aa2d346d257832c4ad3) | MIT · LICENSE · manifest MIT | Interactive chapter app and upgrades | Study only |
| [Nodlik/react-pageflip](https://github.com/Nodlik/react-pageflip/tree/0bb13dd9a5d26719ee8c2a0b7404389ea94e5915) | MIT · LICENSE | HTML page wrapper and settings | Study only |
| [Lumieducation/H5P-Nodejs-library](https://github.com/Lumieducation/H5P-Nodejs-library/tree/4076dc0343f80752d47a4ad872ed254888df4e8e) | GPL-3.0 · LICENSE | Public server interfaces and exports | Exclude source from distribution |

## Release checks

Inspect each deployed artifact, including platform-specific optional libraries. Retain the original notice files in any distribution. Review bundled native libvips and related Sharp binaries separately before distributing containers, plus Lightning CSS and caniuse-lite. No GPL or AGPL game implementation was selected. Do not use the reference projects as a source of unlicensed fonts, illustrations, audio, questions or brands. The academy logo is provided by the project owner and its use is limited to this project. Teacher media still needs a consent and rights workflow. See [notices](THIRD_PARTY_NOTICES.md).
