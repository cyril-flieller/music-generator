# Changelog

## [0.11.1](https://github.com/cyril-flieller/music-generator/compare/v0.11.0...v0.11.1) (2026-12-22)


### Bug Fixes

* **test:** check banjo samples in one assertion, the per-sample expects timed out on CI ([3a26104](https://github.com/cyril-flieller/music-generator/commit/3a26104cf557544fe11dbe5fee66531d400cce31))

## [0.11.0](https://github.com/cyril-flieller/music-generator/compare/v0.10.0...v0.11.0) (2026-12-22)


### Features

* a measured concert hall impulse for the hall reverb ([3307ac8](https://github.com/cyril-flieller/music-generator/commit/3307ac8cee2456b21373e5ec6959f5d36c62779e))
* add a credits screen for the sample libraries ([40b946d](https://github.com/cyril-flieller/music-generator/commit/40b946d1d104b7caf812bd2c0e094747bfbc7534))
* add plucked string sounds: banjo, mandolin, acoustic guitar and acoustic bass ([d11d4a1](https://github.com/cyril-flieller/music-generator/commit/d11d4a113a1c5972dcdca2b9d37b4f8cc41f8872))
* add the Tri Martolod and Old Joe Clark demos ([b4d6160](https://github.com/cyril-flieller/music-generator/commit/b4d6160f69b30b227689f79df0e99b34a20ea5a5))
* FM, modal, organ, reed and bass engines, plus metallic drum machine hats ([82d927d](https://github.com/cyril-flieller/music-generator/commit/82d927d5b34b366829c52163736216c00666c601))
* let the banjo and mandolin ring, with head resonances and sympathetic strings ([8da6d6b](https://github.com/cyril-flieller/music-generator/commit/8da6d6bed27d33738d67227bdcdbed7f598e8684))
* let velocity shape the timbre, not only the level ([8433980](https://github.com/cyril-flieller/music-generator/commit/84339805a0e9ad704b00ffb5abc439d8acab2673))
* play sampled instruments with the synth as fallback, starting with a Splendid Grand piano ([868e784](https://github.com/cyril-flieller/music-generator/commit/868e78461b35eac3e0bf957236c9981bea6cafd3))
* rework the reverb impulses with pre-delay, early reflections and a damped tail ([b3aef97](https://github.com/cyril-flieller/music-generator/commit/b3aef9730270db4ec8adc26f3afd687eff4aa793))
* sampled acoustic, rock, vintage, lofi and brush drum kits ([f2c4a77](https://github.com/cyril-flieller/music-generator/commit/f2c4a772f8ea05b284cd9136d79b49cb5e82041b))
* sampled basses, folk instruments, mallets and electric pianos ([ca0319e](https://github.com/cyril-flieller/music-generator/commit/ca0319e9c9a0292c40468b2faef6f96b81b6007e))
* sampled strings, winds, horn, harp and harpsichord ([15892e0](https://github.com/cyril-flieller/music-generator/commit/15892e07f92772f294e106e71046c2b7fb3dcc80))


### Bug Fixes

* **e2e:** pan the roll with touch events, the CI headless shell does not scroll on a synthesized gesture ([772cc4f](https://github.com/cyril-flieller/music-generator/commit/772cc4f4341dc8c19d22cdc0a809f62cb07a10b1))
* keep every drone preset on its key or chord tones, with a new Pipe drone preset ([59af378](https://github.com/cyril-flieller/music-generator/commit/59af378c9ef36a52295dee7bbf4f2e918f861ce4))

## [0.10.0](https://github.com/cyril-flieller/music-generator/compare/v0.9.0...v0.10.0) (2026-12-21)


### Features

* drop the chord tie, keep the chord dynamic ([0324fff](https://github.com/cyril-flieller/music-generator/commit/0324fff220b80eb177afb601fd4f41bd8a9f249d))
* edit the piano roll like Ableton: resize by the edge, a velocity lane, Legato, draw mode and a grid ([05cd66e](https://github.com/cyril-flieller/music-generator/commit/05cd66ea79435b77a54dc81ae434d3e3b97f4ae3))
* keep a chord card the same size with its options open, the lock next to the options toggle ([1a48502](https://github.com/cyril-flieller/music-generator/commit/1a48502b72a36c4af2506d86989144fd252e7568))
* play a melody note for its written length on a 32nd note grid, like a DAW clip ([4c5a2ca](https://github.com/cyril-flieller/music-generator/commit/4c5a2ca0a800f306b703b5343723f6719fb5fe93))


### Bug Fixes

* **ci:** skip the release PR by the files it touches, a branch filter only matches the base ([90cb4a8](https://github.com/cyril-flieller/music-generator/commit/90cb4a8055121d36f6746ce140c9a90080263eb9))
* **ci:** skip the release PR, drop the duplicate main run and run e2e in parallel jobs ([e49a562](https://github.com/cyril-flieller/music-generator/commit/e49a562f340924165da37fe9dee1ac1ba2aa4bcc))
* end a long track name with an ellipsis in the compact view ([c855f14](https://github.com/cyril-flieller/music-generator/commit/c855f14af97dd31d726c08370172ec7b1c267d81))
* outline a note out of the scale with a solid edge and a ghost note with a dashed one ([904afad](https://github.com/cyril-flieller/music-generator/commit/904afad4ed22bee40d1787175b1e78a714457e2a))
* resume a paused note without replaying it once it has ended ([e1b01a5](https://github.com/cyril-flieller/music-generator/commit/e1b01a52cb71a240334475388f9bcfcc3c4e586c))

## [0.9.0](https://github.com/cyril-flieller/music-generator/compare/v0.8.1...v0.9.0) (2026-12-21)


### Features

* pause playback and resume from the same spot, with icon play, pause and stop buttons ([f6a320e](https://github.com/cyril-flieller/music-generator/commit/f6a320e561221ec9e9f58b62c460d59dc35b6d9b))


### Bug Fixes

* **e2e:** wait for the route slider to settle before dragging it ([6acbc56](https://github.com/cyril-flieller/music-generator/commit/6acbc56548f315e749d6572ec08e98d3c3e1e877))

## [0.8.1](https://github.com/cyril-flieller/music-generator/compare/v0.8.0...v0.8.1) (2026-12-21)


### Bug Fixes

* a click on a compact chord not played yet opens the module like the rest of the strip ([fec5591](https://github.com/cyril-flieller/music-generator/commit/fec5591a7fc533126dd7e4d84feea565248534dc))
* catch a demo part far louder than the rest of its demo ([1d6f0ef](https://github.com/cyril-flieller/music-generator/commit/1d6f0efb7ad189481f872e5fe047df977b65d916))
* **e2e:** make the collapsed drone and pad animation tests deterministic ([84f5070](https://github.com/cyril-flieller/music-generator/commit/84f5070a9a2188af8be7d8adbc74b65be92e6021))
* **e2e:** run two browsers at a time locally so the machine stays usable ([ba70112](https://github.com/cyril-flieller/music-generator/commit/ba701129ebf4887c7113392f5b39f9fa9e64f48c))
* keep chord ties and dynamics at their position when the chords change ([c6dd612](https://github.com/cyril-flieller/music-generator/commit/c6dd612ca93b022628834a92fd2a1def958fa957))
* keep the Symphony 40 storm within 4 dB of the rest of the demo ([00eb856](https://github.com/cyril-flieller/music-generator/commit/00eb8562d3cca190da9908b50e5c22fdcbf6adf8))
* remove the Danse macabre demo ([af1c808](https://github.com/cyril-flieller/music-generator/commit/af1c8089bc2730739d9a335829fd6f905a922d4b))

## [0.8.0](https://github.com/cyril-flieller/music-generator/compare/v0.7.0...v0.8.0) (2026-12-21)


### Features

* choose a roll or notes compact view for piano roll tracks ([4c4ff75](https://github.com/cyril-flieller/music-generator/commit/4c4ff75ce8654f465a6f28eb382ddc15bff9e90f))
* Danse macabre demo ([f7ba84f](https://github.com/cyril-flieller/music-generator/commit/f7ba84ff732397a3632e0f37c9b9d644d24108cd))
* set the compact view of every piano roll track at once in Settings ([4c4ff75](https://github.com/cyril-flieller/music-generator/commit/4c4ff75ce8654f465a6f28eb382ddc15bff9e90f))
* ties between chords, chord dynamics on the card and articulation marks in the piano roll ([6560600](https://github.com/cyril-flieller/music-generator/commit/6560600e2fdd0c2e3a51d8f68276d42e3e59c218))


### Bug Fixes

* bring the intros of Greensleeves, Michao and Korobeiniki up to their verses ([2e4db0b](https://github.com/cyril-flieller/music-generator/commit/2e4db0b95db43abd97f7c2a655adfb5a84024538))
* build Promenade up part by part and check the loudness steps of every demo ([7e02483](https://github.com/cyril-flieller/music-generator/commit/7e02483aaaf82bc221f07e581f93ebc5bd0aa8d7))
* even out the loudness between the parts of Four Seasons and Symphony 40 ([1eba5d9](https://github.com/cyril-flieller/music-generator/commit/1eba5d9597b09de970750f6d7d052757def738b3))
* fade the drone out before its scene ends ([80bdb15](https://github.com/cyril-flieller/music-generator/commit/80bdb15c0fda9f9d1d39c00239c3e1b62a059f3f))
* measure demo loudness to BS.1770 over whole parts, Canon included ([6ba8e4c](https://github.com/cyril-flieller/music-generator/commit/6ba8e4ce47d8a054351c9d4e9a157a1123aa77a3))
* move transpose into the piano roll More menu so its header fits on the title row ([4c4ff75](https://github.com/cyril-flieller/music-generator/commit/4c4ff75ce8654f465a6f28eb382ddc15bff9e90f))
* reveal compact chords as they play ([f6387a7](https://github.com/cyril-flieller/music-generator/commit/f6387a777a71163657f335ffe552d84523830c0f))
* smooth the loudness steps of Mountain King, Promenade and Danse macabre ([11ef053](https://github.com/cyril-flieller/music-generator/commit/11ef053874d8bf76d4ca64d3ab06f0aefd0ede33))

## [0.7.0](https://github.com/cyril-flieller/music-generator/compare/v0.6.0...v0.7.0) (2026-12-20)


### Features

* a song library in IndexedDB, demos open as copies ([#15](https://github.com/cyril-flieller/music-generator/issues/15)) ([2ff71c2](https://github.com/cyril-flieller/music-generator/commit/2ff71c2478c6d2978edd3c01533f7346e1922163))
* call written chords Custom and make random an explicit action ([#13](https://github.com/cyril-flieller/music-generator/issues/13)) ([e8f6c84](https://github.com/cyril-flieller/music-generator/commit/e8f6c84b20bf647c41c99049ba1751ad1ef9811c))
* dynamics and articulation on notes and chords, marked from the scores in every demo ([#16](https://github.com/cyril-flieller/music-generator/issues/16)) ([938fb2f](https://github.com/cyril-flieller/music-generator/commit/938fb2f750fd56f438ae01daf5a09acbe5601fbc))
* more drum patterns in 3/4 and 6/8 ([#14](https://github.com/cyril-flieller/music-generator/issues/14)) ([eaa0a22](https://github.com/cyril-flieller/music-generator/commit/eaa0a223260b52f05a1506e268996eb361623328))


### Bug Fixes

* keep the song list from showing a song twice after a delete ([#17](https://github.com/cyril-flieller/music-generator/issues/17)) ([5a59389](https://github.com/cyril-flieller/music-generator/commit/5a59389d728e1451921df2c96adf00d41fa5d435))
* wait for the settings panel to open before using it in e2e ([#11](https://github.com/cyril-flieller/music-generator/issues/11)) ([b1d3d3a](https://github.com/cyril-flieller/music-generator/commit/b1d3d3a15665907bca45cbdfc5c81768a0baa4b4))

## [0.6.0](https://github.com/cyril-flieller/music-generator/compare/v0.5.0...v0.6.0) (2026-12-20)


### Features

* a mix of levels, pans and effects for every demo ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* a tempo per part, editable on the part card and the scene page, song format v5 ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* bass-then-chords and held-chord-on-two rhythms, and one chord per beat ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* colored note chips for bass, tracks and drone, drum voice abbreviations ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* compact modules on two lines with the same height, playing or stopped ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* demo songs, time signatures and chords outside the key ([#9](https://github.com/cyril-flieller/music-generator/issues/9)) ([4dc26aa](https://github.com/cyril-flieller/music-generator/commit/4dc26aaa1bd5cf5bba6680c07542006d8ae047ae))
* filter decay and key tracking in the sound engine ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* flat dots without outlines on the guitar, improv and bass necks ([#6](https://github.com/cyril-flieller/music-generator/issues/6)) ([4091e2b](https://github.com/cyril-flieller/music-generator/commit/4091e2bbf3c827a520433d264d47dfc07404569a))
* Gnossienne No. 1, Eine kleine Nachtmusik and Promenade demos ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* Greensleeves demo in 6/8, replacing House of the Rising Sun ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* La jument de Michao demo, transcribed from a published flute score ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* oboe, clarinet, bassoon and horn sounds ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* piano, harpsichord, organ, bombarde and bagpipe sounds ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* stopped chord and note chips that shrink, then stack, and rise on hover ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* Symphony No. 40 demo with strings, winds and horns ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* the compact drone strip reveals its notes as it plays ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* The Four Seasons demo, two parts per season at the written tempos ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* the tempo-synced delay follows the part tempo during song playback ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* up to 16 chords per scene, wrapped in rows of 8 on bar lines while playing ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* violin, fast-bowed violin, cello, tutti and spiccato string sounds ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))


### Bug Fixes

* another preset no longer fails when no preset has the chord count ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* chord chips are no longer cut when the line has room ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* demo melodies re-transcribed from published scores ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* Gymnopedie harmony, bass line and piano accompaniment ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))
* the chord count follows the loaded part ([b7a5484](https://github.com/cyril-flieller/music-generator/commit/b7a548485ac76480e6ba4dfc3043814518e523a3))

## [0.5.0](https://github.com/cyril-flieller/music-generator/compare/v0.4.0...v0.5.0) (2026-12-20)


### Features

* a lighter stopped summary for the collapsed drone ([7ebac2c](https://github.com/cyril-flieller/music-generator/commit/7ebac2cb5e801c4fb50e60bc946e2dccb8835643))
* drone harmonics and air controls with an audible preview ([9d03831](https://github.com/cyril-flieller/music-generator/commit/9d03831d1396661e8558f1254dd63754358b7762))
* drone harmonics, air, formant and comb ([24edf4c](https://github.com/cyril-flieller/music-generator/commit/24edf4c5d56dd90d0778645ccd535a5b53a4aa41))
* drone modulators, grain, vary and a channel tap for the grain ([d1f87cd](https://github.com/cyril-flieller/music-generator/commit/d1f87cd9f7365e408fb37923b21c2aa06b49a989))
* drone module interface on desktop and mobile ([b633cbb](https://github.com/cyril-flieller/music-generator/commit/b633cbb13a423140aa099922437abab1efe8a292))
* drone motion, vary, locks, grain and path drawing ([2648065](https://github.com/cyril-flieller/music-generator/commit/26480651f9e6f35460b8f4286eb665aaaa49d0fe))
* drone presets, band pass and a heard drone clock ([93de3bc](https://github.com/cyril-flieller/music-generator/commit/93de3bcc8d3738f8ef77bbee424dc35520afa2d2))
* drone scene model, v3 migration and mixer channel ([25e72f9](https://github.com/cyril-flieller/music-generator/commit/25e72f9227bb962278de044fca5cfe4f14aef52d))
* drone voice leading, corner mix, paths and modulators ([0190bfa](https://github.com/cyril-flieller/music-generator/commit/0190bfaa623802407b71dbb1ad8ea9e21c828ea7))
* drone worklet engine with swarm and filter, driven by the transport ([c22d0cf](https://github.com/cyril-flieller/music-generator/commit/c22d0cfa7f2fae955ac71c077dfc9b2944e3d360))
* load the drone audio worklet with a pages subpath e2e ([957db8e](https://github.com/cyril-flieller/music-generator/commit/957db8ebff4a4be0a1c31fd84897a3e7fc26c389))
* show the held drone notes in the collapsed module while it plays ([38cea21](https://github.com/cyril-flieller/music-generator/commit/38cea21a35f8bed217266c989c75cd2c1dd139ab))
* six more drone presets and a louder radio fog ([27cd323](https://github.com/cyril-flieller/music-generator/commit/27cd323dfd7925c8ab07964a21fac8a7b86ffb50))


### Bug Fixes

* align the drone note colours with the chord columns ([67ba01f](https://github.com/cyril-flieller/music-generator/commit/67ba01f0fead5839eed072b1d44481946127f6d0))
* light the playing drone notes instead of framing the chord ([28d07a3](https://github.com/cyril-flieller/music-generator/commit/28d07a337356fc0d4970d9a3817f028760b26633))
* resolve axe findings and scan the mixer and song view ([7879c01](https://github.com/cyril-flieller/music-generator/commit/7879c01d008df02d8050cfb128e888547502af9c))

## [0.4.0](https://github.com/cyril-flieller/music-generator/compare/v0.3.0...v0.4.0) (2026-12-20)


### Features

* dark mode, violet for current selection and an envelope filter effect ([97cff9e](https://github.com/cyril-flieller/music-generator/commit/97cff9e35ed71086f630a1d014b8d298753e2adf))
* instrument icons, flat chord chips and cards, more effects, inline rename and clearer piano roll ([c927295](https://github.com/cyril-flieller/music-generator/commit/c92729538a2299743306e4284a170f51bb303c52))

## [0.3.0](https://github.com/cyril-flieller/music-generator/compare/v0.2.0...v0.3.0) (2026-12-19)


### Features

* bass lines move both ways toward the next root, phrase rhythms across chords ([53281e0](https://github.com/cyril-flieller/music-generator/commit/53281e002ed241d6418607f43a28998366d92bf0))

## [0.2.0](https://github.com/cyril-flieller/music-generator/compare/v0.1.0...v0.2.0) (2026-12-19)


### Features

* shared chord selection, play from selection and reworked chord and melody options ([7365915](https://github.com/cyril-flieller/music-generator/commit/7365915be37c7e172c3c2bdc367711085fe11d5a))

## 0.1.0 (2026-12-19)


### Features

* 24 more improv arpeggios grouped by family and a random pattern per chord ([cd11248](https://github.com/cyril-flieller/music-generator/commit/cd112485e33db2d949caa720b9e8c726d0e611e0))
* another preset picks a random key and mode, random chords keep the key ([84e2d81](https://github.com/cyril-flieller/music-generator/commit/84e2d8165c31c8630b75ebbe2607599dea179a27))
* chord change patterns, layered improv playback and a mixer with per-track effects ([34c3ac6](https://github.com/cyril-flieller/music-generator/commit/34c3ac6af642b3627e1e22a00744ff0f5e1d6a79))
* chord progression generator with piano, guitar, bass and drums ([6a7ad4c](https://github.com/cyril-flieller/music-generator/commit/6a7ad4cc5938032dddf4b26b26174667993dd778))
* chorus and delay per track, effects in pedalboard order with reverb last ([5efde49](https://github.com/cyril-flieller/music-generator/commit/5efde49288ddf536344418fd39896692c1bf96ab))
* compact sticky toolbar and mobile layout ([0941eb6](https://github.com/cyril-flieller/music-generator/commit/0941eb695cca698829df4fc7fc254fd9a2e1d43f))
* fixed key scale on the neck with rings on the current chord tones ([e072920](https://github.com/cyril-flieller/music-generator/commit/e072920ca77fef8e812e7b46af4b651cae92e6bc))
* improv arpeggios, rhythms and triad views, per-chord rhythms, rhythm notation under tabs ([4654f04](https://github.com/cyril-flieller/music-generator/commit/4654f04e5534ec0586de5d12df90df34c23b76b3))
* improv info row with icons, right aligned on fixed slots ([a715321](https://github.com/cyril-flieller/music-generator/commit/a71532174030a80e50c52954b54a9f0a29ee90ae))
* improv lines target chord tones, with a key scale or a scale per chord ([76b9dcd](https://github.com/cyril-flieller/music-generator/commit/76b9dcde2ece37ae097ceb65131d44eb2101a028))
* long-press to reorder chords on touch screens ([d2df13d](https://github.com/cyril-flieller/music-generator/commit/d2df13d84e1b576e4973e4b23dfc9271a0ca9aed))
* one mixer channel per piano roll track ([2920907](https://github.com/cyril-flieller/music-generator/commit/292090764fecba82cd29dd060cfd1f0c60ae16a0))
* piano roll tracks, live note highlight, mobile mixer and loop fixes ([61045b1](https://github.com/cyril-flieller/music-generator/commit/61045b1e9f0896931ddaeeb05668693f350a8e9f))
* random progressions also pick a random key and mode ([f92acce](https://github.com/cyril-flieller/music-generator/commit/f92acce5d405bd07b72fb015495236518f2fbed0))
* song mode, effects mixer, live collapsed modules and colorblind-safe note colors ([03df4d2](https://github.com/cyril-flieller/music-generator/commit/03df4d26f9dc44afdf9caf70b489be3cb9b14109))
* start and stop improv independently of the backing, with a note on how it follows the chords ([fe8c061](https://github.com/cyril-flieller/music-generator/commit/fe8c0610d56ed6ab2e56145651a46513acd21307))
* start the app on a random preset in a random key and mode ([ecf7988](https://github.com/cyril-flieller/music-generator/commit/ecf79882435d866739035f32e961063c1f3e3940))
* toggle to show or hide the tabs ([fd97e33](https://github.com/cyril-flieller/music-generator/commit/fd97e3363a986c642e235d91e9fe902fd4780281))


### Bug Fixes

* center note letters in dots, subtler chord rings kept inside the position, plain scale notes ([665e832](https://github.com/cyril-flieller/music-generator/commit/665e832d758d9215868fd1a4f00629b38c738ace))
* cut bass holds and drum hits at the real chord length, tabs follow chord changes ([038b9d8](https://github.com/cyril-flieller/music-generator/commit/038b9d8ae0f6552ce4d2120a8c17a21b469d538a))
* draw every triad tone played, light out-of-range keys, rounder bass sounds ([814c203](https://github.com/cyril-flieller/music-generator/commit/814c2030bc2c06bbe02778f5a55d2ed7dd6be1be))
* equal drum pad widths across beats ([d2eabf4](https://github.com/cyril-flieller/music-generator/commit/d2eabf4f421ab0639e84e8780f90c57d0ae80c30))
