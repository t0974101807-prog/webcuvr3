import React, { useState } from "react";
import { Check, Code, Copy } from "lucide-react";

export type FaceSdkLanguage = "wasm" | "cpp" | "python" | "kotlin";

export type FaceSdkThresholds = {
  minFaceSize: number;
  confidenceThreshold: number;
  livenessThreshold: number;
};

const languages: FaceSdkLanguage[] = ["wasm", "cpp", "python", "kotlin"];

export function buildFaceSdkExample(language: FaceSdkLanguage, thresholds: FaceSdkThresholds): string {
  const { minFaceSize, confidenceThreshold, livenessThreshold } = thresholds;

  switch (language) {
    case "wasm":
      return `import { FacePluginSDK } from "@faceplugin/face-sdk";

const sdk = new FacePluginSDK();
await sdk.loadModel("/models");

const results = await sdk.detectFaces(videoElement);
results.forEach(face => {
  const liveness = sdk.checkLiveness(face);
  if (liveness > ${livenessThreshold}) {
    const match = sdk.compare(face, enrolledFace);
    if (match > ${confidenceThreshold}) {
      console.log("Face verified successfully!");
    }
  }
});`;
    case "cpp":
      return `#include "FacePlugin.h"

FacePlugin::SDK sdk;
sdk.Init("/path/to/models", "YOUR_LICENSE_KEY");
sdk.SetMinFaceSize(${minFaceSize});

std::vector<FaceInfo> faces;
sdk.Detect(image_data, width, height, faces);
for (const auto& face : faces) {
    FaceTemplate descriptor;
    sdk.ExtractFeature(image_data, width, height, face, descriptor);
    float score = sdk.Compare(descriptor, enrolled_descriptor);
    if (score > ${confidenceThreshold} / 100.0f) {
        std::cout << "Match successfully!" << std::endl;
    }
}`;
    case "python":
      return `import face_plugin_sdk

sdk = face_plugin_sdk.FaceSDK()
sdk.initialize(model_path="./models", license_key="KEY")
sdk.set_parameter("min_face_size", ${minFaceSize})

faces = sdk.detect_faces(image_data)
for face in faces:
    liveness = sdk.check_liveness(image_data, face)
    if liveness > ${livenessThreshold} / 100:
        score = sdk.compare_features(face.feature, enrolled_feature)
        if score > ${confidenceThreshold} / 100:
            print("Face ID identified!")`;
    case "kotlin":
      return `import com.faceplugin.sdk.FaceEngine

val engine = FaceEngine(context)
engine.init(modelPath = "/assets/models")
engine.setMinFaceSize(${minFaceSize})

val detectedFaces = engine.detectFaces(bitmap)
for (face in detectedFaces) {
    val score = engine.matchFaces(face.descriptor, savedDescriptor)
    if (score > ${confidenceThreshold}f) {
        // Unlocked and triggered Relay
    }
}`;
  }
}

type FaceSdkCodePlaygroundProps = FaceSdkThresholds & {
  language: FaceSdkLanguage;
  onLanguageChange: (language: FaceSdkLanguage) => void;
};

export function FaceSdkCodePlayground({
  language,
  minFaceSize,
  confidenceThreshold,
  livenessThreshold,
  onLanguageChange,
}: FaceSdkCodePlaygroundProps) {
  const [copyMessage, setCopyMessage] = useState("");
  const code = buildFaceSdkExample(language, { minFaceSize, confidenceThreshold, livenessThreshold });

  const copyCode = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable in this browser.");
      }
      await navigator.clipboard.writeText(code);
      setCopyMessage("Đã sao chép mã ví dụ.");
    } catch (error) {
      console.error("Unable to copy FaceID SDK example:", error);
      setCopyMessage("Không thể sao chép. Hãy chọn và sao chép mã thủ công.");
    }
  };

  return (
    <section
      aria-labelledby="face-sdk-playground-heading"
      className="bg-white border border-[#d6e7e5] p-5 rounded-2xl shadow-sm space-y-4"
    >
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#d6e7e5] pb-3">
        <h4 id="face-sdk-playground-heading" className="font-bold text-[#123447] text-sm flex items-center gap-2">
          <Code aria-hidden="true" className="w-4 h-4 text-indigo-300" />
          Faceplugin SDK Code Playground
        </h4>
        <div role="group" aria-label="Ngôn ngữ ví dụ FaceID" className="flex bg-[#edf7f5] p-0.5 rounded-lg border border-[#d6e7e5] text-[10px] font-bold">
          {languages.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={language === option}
              onClick={() => onLanguageChange(option)}
              className={`px-2 py-1 rounded transition uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                language === option ? "bg-indigo-600 text-white" : "text-slate-600 hover:text-[#123447]"
              }`}
            >
              {option === "kotlin" ? "Android" : option}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-[#f7fbfa] p-3.5 rounded-xl border border-[#d6e7e5] font-mono text-[10px] text-[#123447] leading-relaxed overflow-x-auto relative group">
        <button
          type="button"
          onClick={() => void copyCode()}
          aria-label="Copy FaceID SDK example"
          className="absolute top-2 right-2 inline-flex items-center gap-1.5 px-2 py-1.5 bg-white hover:bg-indigo-600 text-slate-700 hover:text-white rounded-lg border border-[#d6e7e5] transition shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          title="Sao chép mã"
        >
          {copyMessage.startsWith("Đã") ? (
            <Check aria-hidden="true" className="w-3.5 h-3.5" />
          ) : (
            <Copy aria-hidden="true" className="w-3.5 h-3.5" />
          )}
          <span>{copyMessage.startsWith("Đã") ? "Đã sao chép" : "Sao chép"}</span>
        </button>
        <pre className="text-left whitespace-pre-wrap pr-20" aria-label={`Ví dụ SDK ${language}`}>
          {code}
        </pre>
        {copyMessage && (
          <p role={copyMessage.startsWith("Không") ? "alert" : "status"} className="mt-3 text-xs text-slate-200">
            {copyMessage}
          </p>
        )}
      </div>
    </section>
  );
}
