import { remuxCapturedVideo } from './mseRemux.mjs'
import { inspectVideoFile } from './videoPreview.mjs'
import { inspectAudioFile } from './audioFile.mjs'
globalThis.__mediaSaverMseRemux = { remuxCapturedVideo }
globalThis.__mediaSaverInspectVideo = inspectVideoFile
globalThis.__mediaSaverInspectAudio = inspectAudioFile
