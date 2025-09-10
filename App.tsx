import React, { useState, useRef, useEffect, useCallback } from 'react';
import { replicateImage, fileToBase64 } from './services/geminiService';
import type { ReplicationResult } from './types';

// Component state for each uploaded image
interface UploadedImage {
    id: string;
    previewUrl: string;
    base64: string;
    mimeType: string;
    isLoading: boolean;
}

// SVG Icons
const UploadIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="mx-auto h-12 w-12 text-gray-400 group-hover:text-blue-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
);

const CloseIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
);

const PlusIcon = ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v12m6-6H6" />
    </svg>
);

const AlertIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-500" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm-1-11a1 1 0 112 0v4a1 1 0 11-2 0V7zm1 6a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" />
    </svg>
);

const DownloadIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
);


const App: React.FC = () => {
    const [uploadedImages, setUploadedImages] = useState<UploadedImage[]>([]);
    const [description, setDescription] = useState<string>('');
    const [generatedImageUrl, setGeneratedImageUrl] = useState<string>('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const MAX_IMAGES = 5;

    useEffect(() => {
        return () => {
            uploadedImages.forEach(img => URL.revokeObjectURL(img.previewUrl));
        };
    }, [uploadedImages]);

    const showError = (message: string) => setError(message);
    const hideError = () => setError(null);
    
    const handleFilesAdded = useCallback(async (files: FileList | null) => {
        hideError();
        if (!files || files.length === 0) return;

        if (uploadedImages.length + files.length > MAX_IMAGES) {
            showError(`คุณสามารถอัปโหลดได้สูงสุด ${MAX_IMAGES} รูปภาพ`);
            return;
        }

        const validFiles = Array.from(files).filter(file => {
             if (file.size > 10 * 1024 * 1024) {
                showError(`ไฟล์ '${file.name}' มีขนาดใหญ่เกินไป (สูงสุด 10MB)`);
                return false;
            }
            return true;
        });

        const placeholderImages = validFiles.map(file => ({
            id: `${file.name}-${Date.now()}-${Math.random()}`,
            previewUrl: URL.createObjectURL(file),
            base64: '',
            mimeType: file.type,
            isLoading: true,
        }));
        setUploadedImages(prev => [...prev, ...placeholderImages]);

        validFiles.forEach((file, index) => {
            const placeholder = placeholderImages[index];
            fileToBase64(file)
                .then(base64 => {
                    setUploadedImages(prev => prev.map(img => 
                        img.id === placeholder.id 
                        ? { ...img, isLoading: false, base64 } 
                        : img
                    ));
                })
                .catch(err => {
                    showError(`ไม่สามารถอ่านไฟล์ภาพ '${file.name}' ได้`);
                    setUploadedImages(prev => prev.filter(img => img.id !== placeholder.id));
                    URL.revokeObjectURL(placeholder.previewUrl);
                    console.error(err);
                });
        });
    }, [uploadedImages.length]);

    const handleRemoveImage = useCallback((idToRemove: string) => {
        setUploadedImages(prev => {
            const imageToRemove = prev.find(img => img.id === idToRemove);
            if (imageToRemove) {
                URL.revokeObjectURL(imageToRemove.previewUrl);
            }
            return prev.filter(img => img.id !== idToRemove);
        });
    }, []);

    const handleGenerate = useCallback(async () => {
        hideError();
        const readyImages = uploadedImages.filter(img => !img.isLoading && img.base64);
        
        if (readyImages.length === 0) {
            showError("กรุณาอัปโหลดภาพก่อน");
            return;
        }

        if (uploadedImages.some(img => img.isLoading)) {
            showError("กรุณารอให้ภาพทั้งหมดอัปโหลดเสร็จสิ้นก่อน");
            return;
        }

        setIsLoading(true);
        setGeneratedImageUrl('');

        try {
            const base64s = readyImages.map(img => img.base64);
            const mimeTypes = readyImages.map(img => img.mimeType);
            const result: ReplicationResult = await replicateImage(base64s, mimeTypes, description);
            if (result.imageUrl) {
                setGeneratedImageUrl(result.imageUrl);
            } else {
                showError("ไม่สามารถสร้างภาพได้ ลองใหม่อีกครั้ง");
            }
        } catch (e) {
            const errorMessage = e instanceof Error ? e.message : 'เกิดข้อผิดพลาดที่ไม่รู้จัก';
            showError(`เกิดข้อผิดพลาด: ${errorMessage}`);
        } finally {
            setIsLoading(false);
        }
    }, [uploadedImages, description]);

    const handleDownloadImage = useCallback(() => {
        if (!generatedImageUrl) return;
        const link = document.createElement('a');
        link.href = generatedImageUrl;
        link.download = `ภาพจากการตกแต่ง-${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }, [generatedImageUrl]);

    const preventDefaults = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
    };
    
    const isAnyImageLoading = uploadedImages.some(img => img.isLoading);
    const readyImageCount = uploadedImages.filter(img => !img.isLoading).length;

    return (
        <main className="container mx-auto max-w-4xl p-4 sm:p-8 w-full">
            <div className="bg-white/80 backdrop-blur-sm rounded-3xl shadow-xl border border-gray-200/80 w-full overflow-hidden">
                <div className="p-8 border-b border-gray-200 bg-slate-50/50 text-center">
                    <h1 className="text-3xl sm:text-4xl font-bold text-gray-800">สร้างภาพจากภาพ</h1>
                    <p className="mt-2 text-gray-600">อัปโหลดภาพต้นฉบับ ใส่คำสั่งเพื่อแก้ไข และสร้างภาพใหม่ด้วย AI</p>
                </div>
                
                <div className="p-8 grid gap-8">
                    {/* Step 1: Upload */}
                    <section aria-labelledby="upload-heading">
                        <div className="flex items-center gap-4 mb-4">
                            <span className="flex items-center justify-center w-8 h-8 bg-blue-100 text-blue-700 font-bold rounded-full">1</span>
                            <h2 id="upload-heading" className="text-xl font-semibold text-gray-800">อัปโหลดภาพต้นฉบับ</h2>
                            {uploadedImages.length > 0 && (
                                <span className="ml-auto text-sm font-medium text-gray-500 bg-gray-100 px-3 py-1 rounded-full">{uploadedImages.length} / {MAX_IMAGES} รูป</span>
                            )}
                        </div>
                        {uploadedImages.length === 0 ? (
                            <div
                                onDragEnter={preventDefaults} onDragOver={preventDefaults} onDragLeave={preventDefaults}
                                onDrop={(e) => { preventDefaults(e); handleFilesAdded(e.dataTransfer.files); }}
                                onClick={() => fileInputRef.current?.click()}
                                className="group mt-1 flex justify-center px-6 pt-10 pb-10 border-2 border-gray-300 border-dashed rounded-2xl cursor-pointer hover:border-blue-500 hover:bg-blue-50/50 transition-colors duration-200"
                            >
                                <div className="space-y-2 text-center">
                                    <UploadIcon />
                                    <div className="flex text-sm text-gray-600">
                                        <span className="relative cursor-pointer rounded-md font-semibold text-blue-600 hover:text-blue-500">
                                            เลือกไฟล์
                                        </span>
                                        <p className="pl-1">หรือลากและวาง</p>
                                    </div>
                                    <p className="text-xs text-gray-500">รองรับ PNG, JPG, GIF ขนาดไม่เกิน 10MB</p>
                                </div>
                            </div>
                        ) : (
                            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                                {uploadedImages.map((image) => (
                                    <div key={image.id} className="relative group aspect-square animate-pop-in">
                                        <img src={image.previewUrl} alt={`Preview of ${image.id}`} className="w-full h-full object-cover rounded-xl shadow-md border border-gray-200" />
                                        {image.isLoading && (
                                            <div className="absolute inset-0 bg-white/80 flex items-center justify-center rounded-xl backdrop-blur-sm">
                                                <div className="spinner-dark"></div>
                                            </div>
                                        )}
                                        {!image.isLoading && (
                                            <button
                                                onClick={() => handleRemoveImage(image.id)}
                                                className="group/tooltip absolute top-2 right-2 bg-black bg-opacity-40 text-white rounded-full p-1.5 hover:bg-opacity-60 focus:outline-none focus:ring-2 focus:ring-white transition-all opacity-0 group-hover:opacity-100"
                                                aria-label="ลบรูปภาพ"
                                            >
                                                <CloseIcon />
                                                <span className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-max px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover/tooltip:opacity-100 transition-opacity pointer-events-none whitespace-nowrap">
                                                    ลบรูปภาพ
                                                </span>
                                            </button>
                                        )}
                                    </div>
                                ))}
                                {uploadedImages.length < MAX_IMAGES && (
                                     <div
                                        onClick={() => fileInputRef.current?.click()}
                                        onDragEnter={preventDefaults} onDragOver={preventDefaults} onDragLeave={preventDefaults}
                                        onDrop={(e) => { preventDefaults(e); handleFilesAdded(e.dataTransfer.files); }}
                                        className="relative group aspect-square flex items-center justify-center border-2 border-gray-300 border-dashed rounded-xl cursor-pointer hover:border-blue-500 hover:bg-blue-50/50 transition-colors duration-200"
                                        aria-label="เพิ่มรูปภาพเพิ่มเติม"
                                    >
                                        <div className="text-center text-gray-500 group-hover:text-blue-600">
                                            <PlusIcon className="mx-auto h-8 w-8 transition-colors" />
                                            <span className="mt-2 block text-sm font-medium">เพิ่มรูปภาพ</span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </section>
                    
                    <input ref={fileInputRef} id="imageUpload" type="file" className="sr-only" accept="image/*" multiple onChange={(e) => handleFilesAdded(e.target.files)} />

                    {/* Step 2: Description */}
                    <section aria-labelledby="prompt-heading">
                        <div className="flex items-center gap-4 mb-4">
                            <span className="flex items-center justify-center w-8 h-8 bg-blue-100 text-blue-700 font-bold rounded-full">2</span>
                            <h2 id="prompt-heading" className="text-xl font-semibold text-gray-800">คำสั่งแก้ไขภาพ (ถ้ามี)</h2>
                        </div>
                        <textarea 
                            id="description" 
                            rows={3}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="w-full p-4 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none transition-shadow" 
                            placeholder="เช่น 'เปลี่ยนพื้นหลังเป็นทะเล' หรือ 'ทำให้ภาพดูเป็นการ์ตูน'"
                        />
                    </section>

                    {/* Error Message */}
                    {error && (
                         <div role="alert" className="flex items-center gap-4 bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl">
                            <AlertIcon />
                            <div>
                                <strong className="font-bold">เกิดข้อผิดพลาด!</strong>
                                <span className="block sm:inline ml-1">{error}</span>
                            </div>
                        </div>
                    )}

                    {/* Generate Button */}
                    <div className="flex justify-center pt-4">
                        <button 
                            onClick={handleGenerate} 
                            disabled={isLoading || readyImageCount === 0 || isAnyImageLoading}
                            className="flex items-center justify-center w-full sm:w-auto bg-gradient-to-br from-blue-500 to-blue-600 text-white font-semibold py-3 px-10 rounded-full shadow-lg hover:shadow-blue-500/50 disabled:bg-gradient-to-br disabled:from-gray-400 disabled:to-gray-500 disabled:shadow-none disabled:cursor-not-allowed transform hover:scale-105 transition-all duration-300"
                        >
                            {isLoading ? (
                                <>
                                    <div className="spinner mr-3"></div>
                                    <span>กำลังสร้างภาพ...</span>
                                </>
                            ) : (
                                'สร้างภาพ'
                            )}
                        </button>
                    </div>
                    
                    {/* Loading State */}
                    {isLoading && (
                        <div className="text-center text-gray-600 animate-fade-in">
                            <p>AI กำลังใช้ความคิดสร้างสรรค์...</p>
                            <p className="text-sm text-gray-500">ขั้นตอนนี้อาจใช้เวลาสักครู่</p>
                        </div>
                    )}
                    
                    {/* Generated Image */}
                    {generatedImageUrl && !isLoading && (
                        <section aria-labelledby="result-heading" className="pt-8 border-t border-gray-200 animate-fade-in">
                            <div className="flex items-center gap-4 mb-4">
                                <span className="flex items-center justify-center w-8 h-8 bg-green-100 text-green-700 font-bold rounded-full">3</span>
                                <h2 id="result-heading" className="text-xl font-semibold text-gray-800">ภาพที่สร้างเสร็จ</h2>
                            </div>
                            <div className="mt-4 flex justify-center">
                               <div className="relative group rounded-xl overflow-hidden shadow-lg border border-gray-200">
                                    <img src={generatedImageUrl} alt="Generated" className="max-w-full h-auto" />
                                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                                        <button onClick={handleDownloadImage} className="flex items-center gap-2 text-white font-semibold bg-white/20 backdrop-blur-sm py-2 px-4 rounded-full hover:bg-white/30 transition-colors">
                                            <DownloadIcon/>
                                            <span>ดาวน์โหลด</span>
                                        </button>
                                    </div>
                               </div>
                            </div>
                        </section>
                    )}
                </div>
            </div>
        </main>
    );
};

export default App;