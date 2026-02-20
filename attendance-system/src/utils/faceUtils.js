// wrapper around face-api.js to load models and get descriptors
import * as faceapi from "face-api.js";

const MODEL_URL = "/models"; // files must be in frontend/public/models

// Load the required models: SSD MobileNetV1 (detector), landmarks, recognition
export async function loadFaceModels() {
  await faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL); // 👈 switched from tiny to SSD
  await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
  await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
  console.log("SSD MobileNetV1 + Landmarks + Recognition models loaded!");
}

// Extract one face descriptor from a <video> element
export async function getSingleFaceDescriptorFromVideo(videoEl) {
  // SSD MobileNetV1 detection options
  const options = new faceapi.SsdMobilenetv1Options({
    minConfidence: 0.5, // adjust if needed: 0.4 more sensitive, 0.6 stricter
  });

  const detection = await faceapi
    .detectSingleFace(videoEl, options)
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) return null;

  // Convert Float32Array descriptor → plain array for JSON storage
  return Array.from(detection.descriptor);
}

// Utility: Euclidean distance between two descriptors
export function euclideanDistance(arr1, arr2) {
  let sum = 0;
  for (let i = 0; i < arr1.length; i++) {
    const d = arr1[i] - arr2[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}
