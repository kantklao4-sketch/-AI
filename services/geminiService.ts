import { GoogleGenAI, Modality, GenerateContentResponse } from "@google/genai";
import type { ReplicationResult } from '../types';

export const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.onerror = (error) => reject(error);
  });
};

export const replicateImage = async (
  base64Images: string[],
  mimeTypes: string[],
  prompt: string
): Promise<ReplicationResult> => {
  try {
    if (!process.env.API_KEY) {
      throw new Error("ไม่พบ API key กรุณาตั้งค่าในตัวแปรสภาพแวดล้อม API_KEY");
    }
    
    // Initialize the AI client here to prevent app crash on load if API key is missing.
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    const imageParts = base64Images.map((base64Image, index) => ({
      inlineData: {
        data: base64Image,
        mimeType: mimeTypes[index],
      },
    }));

    const textPart = { text: prompt };

    const response: GenerateContentResponse = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image-preview',
      contents: {
        parts: [...imageParts, textPart],
      },
      config: {
        responseModalities: [Modality.IMAGE, Modality.TEXT],
      },
    });

    const result: ReplicationResult = { imageUrl: null, text: null };

    if (response.candidates && response.candidates.length > 0) {
      const candidate = response.candidates[0];
      for (const part of candidate.content.parts) {
        if (part.inlineData) {
          const base64ImageBytes: string = part.inlineData.data;
          result.imageUrl = `data:${part.inlineData.mimeType};base64,${base64ImageBytes}`;
        } else if (part.text) {
          result.text = part.text;
        }
      }
    }
    
    if (!result.imageUrl && !result.text) {
        throw new Error("โมเดลไม่ตอบกลับเป็นภาพหรือข้อความที่ถูกต้อง กรุณาลองอีกครั้งด้วยภาพหรือคำสั่งอื่น");
    }

    return result;
  } catch (error) {
    console.error("Error calling Gemini API:", error);
    const errorMessage = error instanceof Error ? error.message : "เกิดข้อผิดพลาดที่ไม่รู้จัก";
    throw new Error(`การสร้างภาพล้มเหลว: ${errorMessage}`);
  }
};