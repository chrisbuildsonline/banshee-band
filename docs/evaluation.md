# Classifier evaluation

Written by `bun run classify:eval` (tests/classify/eval.ts). A held-out set of 37 real recordings, none of them the six demo clips, all CC0 or public domain (listed below). Each clip runs through the same YAMNet model (TF.js, CPU backend in Node, threshold 0.15) and is decided the way the station decides a clip: `summariseClassifications` over its 0.975 s frames.

What it is not: a measurement in a real room with the app's microphone, or with Deaf and hard-of-hearing users. The clips are short web recordings trimmed to the sound; some are lossy previews.

## Result

<!-- eval:start -->
**Live rule** (what listening does: an alert for every window that hears a class): 30 of 37 clips heard as the right class (81.1%), 5 missed, 2 heard as a wrong class. **Whole-clip rule** (Try a sound: the most frequent class of all frames, silence included): 19 of 37 (51.4%).

| Actual \ Heard as | Knock | Doorbell | Alarm | Baby | Vehicle | Voice | Other | Recall |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Knock** (7) | **5** | · | · | · | · | · | 2 | 71.4% |
| **Doorbell** (6) | · | **4** | 1 | · | · | · | 1 | 66.7% |
| **Alarm** (6) | · | · | **5** | · | · | · | 1 | 83.3% |
| **Baby** (6) | · | · | · | **5** | · | 1 | · | 83.3% |
| **Vehicle** (6) | · | · | · | · | **5** | · | 1 | 83.3% |
| **Voice** (6) | · | · | · | · | · | **6** | · | 100% |
<!-- eval:end -->

"Other" means YAMNet heard nothing it maps to one of the six classes above the threshold, so the station would show no alert: a miss, not a false alarm.

The whole-clip rule (Try a sound) counts silent frames too, so a short knock or horn in a longer recording loses to "other":

| Actual \ Heard as | Knock | Doorbell | Alarm | Baby | Vehicle | Voice | Other | Recall |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Knock** (7) | **2** | · | · | · | · | · | 5 | 28.6% |
| **Doorbell** (6) | · | **3** | 1 | · | · | · | 2 | 50% |
| **Alarm** (6) | · | · | **5** | · | · | · | 1 | 83.3% |
| **Baby** (6) | · | · | · | **4** | · | 1 | 1 | 66.7% |
| **Vehicle** (6) | · | · | · | · | **2** | · | 4 | 33.3% |
| **Voice** (6) | · | · | · | · | · | **3** | 3 | 50% |

## Every clip

| Clip | Actual | Live rule | Whole clip | Top label (whole clip) | Frames |
|---|---|---|---|---|---:|
| knock-01.wav | Knock | Knock | Other | Silence | 6 |
| knock-02.wav | Knock | Other | Other | Glass | 1 |
| knock-03.wav | Knock | Other | Other | Sound effect | 11 |
| doorbell-01.wav | Doorbell | Alarm | Alarm | Alarm clock | 7 |
| doorbell-02.wav | Doorbell | Doorbell | Doorbell | Doorbell | 4 |
| doorbell-03.wav | Doorbell | Doorbell | Other | Music | 11 |
| doorbell-04.wav | Doorbell | Doorbell | Doorbell | Doorbell | 11 |
| doorbell-05.wav | Doorbell | Doorbell | Doorbell | Doorbell | 11 |
| alarm-01.wav | Alarm | Alarm | Alarm | Alarm | 11 |
| alarm-02.wav | Alarm | Alarm | Alarm | Alarm | 11 |
| alarm-03.wav | Alarm | Other | Other | Music | 11 |
| alarm-04.wav | Alarm | Alarm | Alarm | Alarm clock | 9 |
| baby-01.wav | Baby | Baby | Baby | Crying, sobbing | 11 |
| baby-02.wav | Baby | Baby | Baby | Crying, sobbing | 11 |
| voice-01.wav | Voice | Voice | Voice | Speech | 11 |
| voice-02.wav | Voice | Voice | Other | Cheering | 11 |
| voice-03.wav | Voice | Voice | Other | Applause | 11 |
| voice-04.wav | Voice | Voice | Other | Applause | 11 |
| voice-05.wav | Voice | Voice | Voice | Speech | 11 |
| voice-06.wav | Voice | Voice | Voice | Speech | 11 |
| knock-04.wav | Knock | Knock | Other | Silence | 5 |
| knock-05.wav | Knock | Knock | Knock | Knock | 2 |
| knock-06.wav | Knock | Knock | Knock | Knock | 8 |
| knock-07.wav | Knock | Knock | Other | Inside, small room | 11 |
| doorbell-06.wav | Doorbell | Other | Other | Glass | 10 |
| alarm-05.wav | Alarm | Alarm | Alarm | Smoke detector, smoke alarm | 11 |
| alarm-06.wav | Alarm | Alarm | Alarm | Smoke detector, smoke alarm | 11 |
| baby-03.wav | Baby | Voice | Voice | Speech | 8 |
| baby-04.wav | Baby | Baby | Baby | Crying, sobbing | 9 |
| baby-05.wav | Baby | Baby | Other | Domestic animals, pets | 11 |
| baby-06.wav | Baby | Baby | Baby | Crying, sobbing | 11 |
| vehicle-01.wav | Vehicle | Vehicle | Vehicle | Vehicle horn, car horn, honking | 11 |
| vehicle-02.wav | Vehicle | Vehicle | Vehicle | Vehicle horn, car horn, honking | 5 |
| vehicle-03.wav | Vehicle | Vehicle | Other | Silence | 8 |
| vehicle-04.wav | Vehicle | Vehicle | Other | Silence | 3 |
| vehicle-05.wav | Vehicle | Vehicle | Other | Music | 11 |
| vehicle-06.wav | Vehicle | Other | Other | Music | 11 |

## Sources and licences

The files are in `eval/clips/`, 16 kHz mono WAV, trimmed to the sound. `eval/clips/manifest.json` has the trim window of each.

| Clip | Class | Source | Author | Licence |
|---|---|---|---|---|
| knock-01.wav | Knock | [Knock on door.wav](https://commons.wikimedia.org/wiki/File:Knock_on_door.wav) | Asud12 | CC0 |
| knock-02.wav | Knock | [Door knocker audio.ogg](https://commons.wikimedia.org/wiki/File:Door_knocker_audio.ogg) | Mx. Granger | CC0 |
| knock-03.wav | Knock | [Knocking on wood or door.ogg](https://commons.wikimedia.org/wiki/File:Knocking_on_wood_or_door.ogg) | stephan | Public domain |
| doorbell-01.wav | Doorbell | [Doorbell-old-tring.ogg](https://commons.wikimedia.org/wiki/File:Doorbell-old-tring.ogg) | not stated on Commons page | Public domain |
| doorbell-02.wav | Doorbell | [Doorbell-cheap-dingdong.ogg](https://commons.wikimedia.org/wiki/File:Doorbell-cheap-dingdong.ogg) | not stated on Commons page | Public domain |
| doorbell-03.wav | Doorbell | [Doorbell-classic-dingdong.ogg](https://commons.wikimedia.org/wiki/File:Doorbell-classic-dingdong.ogg) | not stated on Commons page | Public domain |
| doorbell-04.wav | Doorbell | [Electronic doorbell.ogg](https://commons.wikimedia.org/wiki/File:Electronic_doorbell.ogg) | drb400atx | CC0 |
| doorbell-05.wav | Doorbell | [Mechanical doorbel.ogg](https://commons.wikimedia.org/wiki/File:Mechanical_doorbel.ogg) | drb400atx | CC0 |
| alarm-01.wav | Alarm | [Smoke alarm.ogg](https://commons.wikimedia.org/wiki/File:Smoke_alarm.ogg) | cori | Public domain |
| alarm-02.wav | Alarm | [NFPA Fire Alarm.ogg](https://commons.wikimedia.org/wiki/File:NFPA_Fire_Alarm.ogg) | Awesome Aasim | Public domain |
| alarm-03.wav | Alarm | [Alarm or siren.ogg](https://commons.wikimedia.org/wiki/File:Alarm_or_siren.ogg) | stephan | Public domain |
| alarm-04.wav | Alarm | [Alarm Clock (Directory.Audio).mp3](https://commons.wikimedia.org/wiki/File:Alarm_Clock_(Directory.Audio).mp3) | Yoo-toob-FX (https://directory.audio/authoritems/665-yoo-toob-fx, https://web.archive.org/web/20230721115857/https://dir | CC0 |
| baby-01.wav | Baby | [Babys disappointed crying.oga](https://commons.wikimedia.org/wiki/File:Babys_disappointed_crying.oga) | natalie | Public domain |
| baby-02.wav | Baby | [Baby long wanting cry.ogg](https://commons.wikimedia.org/wiki/File:Baby_long_wanting_cry.ogg) | natalie | Public domain |
| voice-01.wav | Voice | [Barack Obama inauguration speech 2009.ogg](https://commons.wikimedia.org/wiki/File:Barack_Obama_inauguration_speech_2009.ogg) | Barack Obama, recorded and uploaded by User:Matthewedwards | Public domain |
| voice-02.wav | Voice | [Barack Obama inauguration speech 2009.ogg](https://commons.wikimedia.org/wiki/File:Barack_Obama_inauguration_speech_2009.ogg) | Barack Obama, recorded and uploaded by User:Matthewedwards | Public domain |
| voice-03.wav | Voice | [State of the Union Address (January 25, 2011) Barack Obama (WhiteHouse.gov).ogg](https://commons.wikimedia.org/wiki/File:State_of_the_Union_Address_(January_25,_2011)_Barack_Obama_(WhiteHouse.gov).ogg) | Whitehouse.gov | Public domain |
| voice-04.wav | Voice | [State of the Union Address (January 25, 2011) Barack Obama (WhiteHouse.gov).ogg](https://commons.wikimedia.org/wiki/File:State_of_the_Union_Address_(January_25,_2011)_Barack_Obama_(WhiteHouse.gov).ogg) | Whitehouse.gov | Public domain |
| voice-05.wav | Voice | [John F Kennedy Address on the Buildup of Arms in Cuba.ogg](https://commons.wikimedia.org/wiki/File:John_F_Kennedy_Address_on_the_Buildup_of_Arms_in_Cuba.ogg) | John F. Kennedy | Public domain |
| voice-06.wav | Voice | [John F Kennedy Address on the Buildup of Arms in Cuba.ogg](https://commons.wikimedia.org/wiki/File:John_F_Kennedy_Address_on_the_Buildup_of_Arms_in_Cuba.ogg) | John F. Kennedy | Public domain |
| knock-04.wav | Knock | [Door Knock - 42.wav](https://freesound.org/s/193873/) | Ligidium | CC0 1.0 |
| knock-05.wav | Knock | [door_knock.wav](https://freesound.org/s/268500/) | wjtaylor | CC0 1.0 |
| knock-06.wav | Knock | [Knocking on door.WAV](https://freesound.org/s/407191/) | Spyboticer | CC0 1.0 |
| knock-07.wav | Knock | [Door knocking (twice)](https://freesound.org/s/700663/) | DigPro120 | CC0 1.0 |
| doorbell-06.wav | Doorbell | [Doorbell from Inside of the House](https://freesound.org/s/786690/) | srorie2 | CC0 1.0 |
| alarm-05.wav | Alarm | [Smoke detector alarm, close perspective.wav](https://freesound.org/s/369848/) | SpliceSound | CC0 1.0 |
| alarm-06.wav | Alarm | [Smoke Detector Alarm](https://freesound.org/s/882929/) | Qvantor | CC0 1.0 |
| baby-03.wav | Baby | [Crying baby 2](https://freesound.org/s/668793/) | MBPL | CC0 1.0 |
| baby-04.wav | Baby | [baby1.wav](https://freesound.org/s/668664/) | tangjingyuan | CC0 1.0 |
| baby-05.wav | Baby | [baby crying.wav](https://freesound.org/s/154834/) | pawsound | CC0 1.0 |
| baby-06.wav | Baby | [baby crying loud](https://freesound.org/s/436915/) | organicmanpl | CC0 1.0 |
| vehicle-01.wav | Vehicle | [Car Horn sound](https://freesound.org/s/545015/) | Legnalegna55 | CC0 1.0 |
| vehicle-02.wav | Vehicle | [Car Horn Mercury Marquis.mp3](https://freesound.org/s/558842/) | DigPro120 | CC0 1.0 |
| vehicle-03.wav | Vehicle | [Car Horn.wav](https://freesound.org/s/83465/) | bsumusictech | CC0 1.0 |
| vehicle-04.wav | Vehicle | [carhorn.wav](https://freesound.org/s/118070/) | ipears1 | CC0 1.0 |
| vehicle-05.wav | Vehicle | [Police Siren](https://freesound.org/s/746302/) | TitanKaempfer | CC0 1.0 |
| vehicle-06.wav | Vehicle | [Ambulance Siren Passing By](https://freesound.org/s/882918/) | Qvantor | CC0 1.0 |
