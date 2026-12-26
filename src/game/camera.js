// Webcam + MediaPipe pose tracking. Loaded lazily, only when scoring is on.
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export async function createCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser has no camera access.');
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
    audio: false,
  });
  try {
    video.srcObject = stream;
    await video.play();
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(`${import.meta.env.BASE_URL}mediapipe-wasm`);
    const make = (delegate) => PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
    });
    let landmarker;
    try { landmarker = await make('GPU'); } catch { landmarker = await make('CPU'); }

    let lastVideoTime = -1;
    return {
      video,
      get aspect() { return (video.videoWidth || 4) / (video.videoHeight || 3); },
      // Returns landmarks for a new video frame, null if no body, undefined if no new frame.
      detect() {
        if (video.readyState < 2 || video.currentTime === lastVideoTime) return undefined;
        lastVideoTime = video.currentTime;
        const res = landmarker.detectForVideo(video, performance.now());
        return res.landmarks?.[0] ?? null;
      },
      stop() {
        stream.getTracks().forEach((t) => t.stop());
        video.srcObject = null;
        landmarker.close();
      },
    };
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    throw err;
  }
}
