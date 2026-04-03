import { Settings, Zap, SwitchCamera, ChevronLeft, Download, Upload, RotateCcw, X } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hasCamera, setHasCamera] = useState(false);
  const [captures, setCaptures] = useState<string[]>([]);
  const [isFlashing, setIsFlashing] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [iso, setIso] = useState(400);
  const [ev, setEv] = useState(0);
  const [focusMode, setFocusMode] = useState('auto');
  const [focusDistance, setFocusDistance] = useState(50);
  const [isLightPainting, setIsLightPainting] = useState(false);
  const [blendMode, setBlendMode] = useState('lighten');
  const [isCapturing, setIsCapturing] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const requestRef = useRef<number>(null);
  const accumulateCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
      }
    };
  }, []);

  useEffect(() => {
    async function setupCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' }
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setHasCamera(true);
        }
      } catch (err) {
        console.error("Error accessing camera:", err);
      }
    }
    setupCamera();

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      const track = stream.getVideoTracks()[0];
      if (track && track.applyConstraints) {
        try {
          const mode = focusMode === 'auto' ? 'continuous' : 'manual';
          // @ts-ignore
          const capabilities = track.getCapabilities ? track.getCapabilities() : {};
          
          // Only apply if we don't know capabilities, or if the mode is explicitly supported
          // @ts-ignore
          if (!capabilities.focusMode || capabilities.focusMode.includes(mode)) {
            const constraints: any = { focusMode: mode };
            // @ts-ignore
            if (mode === 'manual' && capabilities.focusDistance) {
              constraints.focusDistance = focusDistance / 100;
            }
            // @ts-ignore
            const promise = track.applyConstraints({
              advanced: [constraints]
            });
            if (promise && promise.catch) {
              promise.catch(err => console.warn("Unsupported constraint:", err));
            }
          } else {
            console.warn(`Focus mode '${mode}' not supported by this device.`);
          }
        } catch (err) {
          console.warn("Focus mode constraint not supported:", err);
        }
      }
    }
  }, [focusMode, focusDistance, hasCamera]);

  const capturePhoto = () => {
    // Flash effect
    setIsFlashing(true);
    setTimeout(() => setIsFlashing(false), 150);

    if (!videoRef.current || !canvasRef.current || !hasCamera) {
      // Fallback if camera is not available: just download the placeholder image
      const fallbackUrl = "https://images.unsplash.com/photo-1542273917363-3b1817f69a2d?q=80&w=2074&auto=format&fit=crop";
      setCaptures(prev => [fallbackUrl, ...prev]);
      
      const link = document.createElement('a');
      link.href = fallbackUrl;
      link.download = `capture-${Date.now()}.jpg`;
      link.click();
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;

    // Set canvas dimensions to match video
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Apply ISO and Focus filter
      const brightness = 0.4 + Math.log2(iso / 100) * 0.25;
      const blurAmount = focusMode === 'manual' ? Math.abs(focusDistance - 50) / 10 : 0;
      const blur = blurAmount > 0 ? `blur(${blurAmount}px)` : '';
      ctx.filter = `grayscale(20%) brightness(${brightness}) ${blur}`.trim();

      // Apply zoom crop
      if (zoom > 1) {
        const zoomWidth = canvas.width / zoom;
        const zoomHeight = canvas.height / zoom;
        const startX = (canvas.width - zoomWidth) / 2;
        const startY = (canvas.height - zoomHeight) / 2;
        
        ctx.drawImage(
          video, 
          startX, startY, zoomWidth, zoomHeight, // Source crop
          0, 0, canvas.width, canvas.height    // Destination
        );
      } else {
        // Draw the current video frame to the canvas
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      }
      
      // Convert to image data URL
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setCaptures(prev => [dataUrl, ...prev]);

      // Trigger download
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `capture-${Date.now()}.jpg`;
      link.click();
    }
  };

  const startLightPainting = () => {
    if (!hasCamera) {
      alert("Camera required for light painting.");
      return;
    }
    setIsCapturing(true);
    const video = videoRef.current;
    const canvas = accumulateCanvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const drawFrame = () => {
      if (!videoRef.current || !accumulateCanvasRef.current) return;
      
      const brightness = 0.4 + Math.log2(iso / 100) * 0.25;
      const blurAmount = focusMode === 'manual' ? Math.abs(focusDistance - 50) / 10 : 0;
      const blur = blurAmount > 0 ? `blur(${blurAmount}px)` : '';
      ctx.filter = `grayscale(20%) brightness(${brightness}) ${blur}`.trim();
      ctx.globalCompositeOperation = blendMode as GlobalCompositeOperation;

      if (zoom > 1) {
        const zoomWidth = canvas.width / zoom;
        const zoomHeight = canvas.height / zoom;
        const startX = (canvas.width - zoomWidth) / 2;
        const startY = (canvas.height - zoomHeight) / 2;
        
        ctx.drawImage(
          video, 
          startX, startY, zoomWidth, zoomHeight,
          0, 0, canvas.width, canvas.height
        );
      } else {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      }

      requestRef.current = requestAnimationFrame(drawFrame);
    };

    // Draw first frame normally
    const brightness = 0.4 + Math.log2(iso / 100) * 0.25;
    const blurAmount = focusMode === 'manual' ? Math.abs(focusDistance - 50) / 10 : 0;
    const blur = blurAmount > 0 ? `blur(${blurAmount}px)` : '';
    ctx.filter = `grayscale(20%) brightness(${brightness}) ${blur}`.trim();
    ctx.globalCompositeOperation = 'source-over';
    if (zoom > 1) {
        const zoomWidth = canvas.width / zoom;
        const zoomHeight = canvas.height / zoom;
        const startX = (canvas.width - zoomWidth) / 2;
        const startY = (canvas.height - zoomHeight) / 2;
        ctx.drawImage(video, startX, startY, zoomWidth, zoomHeight, 0, 0, canvas.width, canvas.height);
    } else {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }

    requestRef.current = requestAnimationFrame(drawFrame);
  };

  const stopLightPainting = () => {
    setIsCapturing(false);
    if (requestRef.current) {
      cancelAnimationFrame(requestRef.current);
    }
    
    const canvas = accumulateCanvasRef.current;
    if (canvas) {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setCaptures(prev => [dataUrl, ...prev]);

      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `light-painting-${Date.now()}.jpg`;
      link.click();
    }
  };

  const handleShutter = () => {
    if (isLightPainting) {
      if (isCapturing) {
        stopLightPainting();
      } else {
        startLightPainting();
      }
    } else {
      capturePhoto();
    }
  };

  const handleResetSettings = () => {
    setZoom(1);
    setIso(400);
    setEv(0);
    setFocusMode('auto');
    setFocusDistance(50);
    setIsLightPainting(false);
    setBlendMode('lighten');
  };

  const handleSaveSettings = () => {
    const settings = { zoom, iso, ev, focusMode, focusDistance, isLightPainting, blendMode };
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'camera-settings.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadSettings = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const settings = JSON.parse(event.target?.result as string);
        if (settings.zoom !== undefined) setZoom(settings.zoom);
        if (settings.iso !== undefined) setIso(settings.iso);
        if (settings.ev !== undefined) setEv(settings.ev);
        if (settings.focusMode !== undefined) setFocusMode(settings.focusMode);
        if (settings.focusDistance !== undefined) setFocusDistance(settings.focusDistance);
        if (settings.isLightPainting !== undefined) setIsLightPainting(settings.isLightPainting);
        if (settings.blendMode !== undefined) setBlendMode(settings.blendMode);
        setShowSettings(false);
      } catch (err) {
        alert("Invalid settings file");
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const lastCapture = captures.length > 0 ? captures[0] : null;

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden font-sans select-none">
      {/* Gallery View Overlay */}
      <AnimatePresence>
        {showGallery && (
          <motion.div 
            initial={{ opacity: 0, y: '100%' }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="absolute inset-0 z-[100] bg-black flex flex-col"
          >
            {/* Gallery Header */}
            <div className="flex items-center justify-between px-6 py-12 bg-black/90 backdrop-blur-md z-10">
              <button 
                onClick={() => setShowGallery(false)} 
                className="text-white p-2 -ml-2 hover:bg-white/10 rounded-full transition-colors"
              >
                <ChevronLeft size={32} strokeWidth={2} />
              </button>
              <h1 className="text-white font-bold text-lg tracking-widest uppercase">Gallery</h1>
              <div className="w-12"></div> {/* Spacer for centering */}
            </div>
            
            {/* Gallery Grid (Masonry) */}
            <div className="flex-1 overflow-y-auto p-3">
              {captures.length === 0 ? (
                <div className="flex items-center justify-center h-full text-white/50 font-medium tracking-wide">
                  No photos captured yet
                </div>
              ) : (
                <div className="columns-2 md:columns-3 gap-3 space-y-3">
                  {captures.map((src, idx) => {
                    const aspectClass = idx % 3 === 0 ? 'aspect-[3/4]' : idx % 2 === 0 ? 'aspect-[4/3]' : 'aspect-square';
                    return (
                      <motion.div 
                        key={idx} 
                        className={`relative break-inside-avoid cursor-pointer overflow-hidden rounded-xl bg-gray-900 ${aspectClass}`}
                        onClick={() => setSelectedImageIndex(idx)}
                        whileHover={{ scale: 0.98 }}
                        whileTap={{ scale: 0.95 }}
                      >
                        <motion.img 
                          layoutId={`gallery-img-${idx}`}
                          src={src} 
                          alt={`Capture ${idx}`} 
                          className="w-full h-full object-cover"
                        />
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full Screen Image View */}
      <AnimatePresence>
        {selectedImageIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[110] bg-black flex flex-col"
          >
            {/* Header / Close */}
            <div className="absolute top-0 left-0 w-full p-6 pt-12 z-10 flex justify-between items-center bg-gradient-to-b from-black/80 to-transparent">
              <button 
                onClick={() => setSelectedImageIndex(null)} 
                className="text-white p-2 bg-black/40 hover:bg-black/60 rounded-full backdrop-blur-md transition-colors"
              >
                <ChevronLeft size={28} strokeWidth={2} />
              </button>
              <span className="text-white/80 text-sm font-medium tracking-widest">
                {selectedImageIndex + 1} / {captures.length}
              </span>
              <div className="w-11"></div>
            </div>

            {/* Main Image */}
            <div className="flex-1 relative flex items-center justify-center overflow-hidden">
              <motion.img
                layoutId={`gallery-img-${selectedImageIndex}`}
                src={captures[selectedImageIndex]}
                className="w-full h-full object-contain"
                transition={{ type: "spring", damping: 25, stiffness: 300 }}
              />
            </div>

            {/* Filmstrip */}
            <motion.div 
              initial={{ y: 100 }}
              animate={{ y: 0 }}
              exit={{ y: 100 }}
              className="h-32 bg-black/90 border-t border-white/10 flex items-center px-6 overflow-x-auto gap-3 pb-6"
            >
              {captures.map((src, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedImageIndex(idx)}
                  className={`relative h-16 w-16 flex-shrink-0 rounded-lg overflow-hidden transition-all duration-300 ${
                    selectedImageIndex === idx 
                      ? 'ring-2 ring-white scale-110 shadow-lg z-10' 
                      : 'opacity-40 hover:opacity-100 scale-95'
                  }`}
                >
                  <img src={src} className="w-full h-full object-cover" />
                </button>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings View Overlay */}
      <AnimatePresence>
        {showSettings && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="absolute inset-0 z-[120] bg-black/95 backdrop-blur-xl flex flex-col items-center justify-center p-6"
          >
            <button 
              onClick={() => setShowSettings(false)}
              className="absolute top-12 right-6 text-white p-2 bg-white/10 hover:bg-white/20 rounded-full transition-colors"
            >
              <X size={28} strokeWidth={2} />
            </button>

            <h2 className="text-white text-2xl font-bold tracking-widest uppercase mb-12">Settings</h2>

            <div className="w-full max-w-sm space-y-8">
              <div className="space-y-3">
                <label className="text-white/60 text-xs font-bold tracking-widest uppercase ml-2">Light Painting Blend</label>
                <div className="grid grid-cols-2 gap-2">
                  {['source-over', 'lighten', 'multiply', 'screen', 'overlay', 'difference', 'color'].map(mode => (
                    <button
                      key={mode}
                      onClick={() => setBlendMode(mode)}
                      className={`py-3 px-4 rounded-xl text-sm font-medium tracking-wide transition-all ${blendMode === mode ? 'bg-[#2dd4bf] text-black shadow-[0_0_15px_rgba(45,212,191,0.4)]' : 'bg-white/10 text-white hover:bg-white/20'}`}
                    >
                      {mode === 'source-over' ? 'None' : mode.charAt(0).toUpperCase() + mode.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-white/60 text-xs font-bold tracking-widest uppercase ml-2">System</label>
                <button 
                  onClick={handleResetSettings}
                className="w-full flex items-center justify-between bg-white/10 hover:bg-white/20 text-white px-6 py-4 rounded-2xl transition-colors"
              >
                <span className="font-medium tracking-wide">Reset Controls</span>
                <RotateCcw size={20} />
              </button>

              <button 
                onClick={handleSaveSettings}
                className="w-full flex items-center justify-between bg-white/10 hover:bg-white/20 text-white px-6 py-4 rounded-2xl transition-colors"
              >
                <span className="font-medium tracking-wide">Save Settings (JSON)</span>
                <Download size={20} />
              </button>

              <button 
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-between bg-white/10 hover:bg-white/20 text-white px-6 py-4 rounded-2xl transition-colors"
              >
                <span className="font-medium tracking-wide">Load Settings (JSON)</span>
                <Upload size={20} />
              </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden File Input for Loading Settings */}
      <input 
        type="file" 
        accept=".json" 
        ref={fileInputRef} 
        onChange={handleLoadSettings} 
        className="hidden" 
      />

      {/* Flash Overlay */}
      <div 
        className={`absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-100 ${
          isFlashing ? 'opacity-100' : 'opacity-0'
        }`} 
      />

      {/* Background Camera Feed */}
      <div className="absolute inset-0 z-0">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover transition-transform duration-100 ease-out ${hasCamera ? 'block' : 'hidden'}`}
          style={{ 
            transform: `scale(${zoom})`,
            filter: `grayscale(20%) brightness(${0.4 + Math.log2(iso / 100) * 0.25}) ${focusMode === 'manual' && Math.abs(focusDistance - 50) > 0 ? `blur(${Math.abs(focusDistance - 50) / 10}px)` : ''}`.trim()
          }}
        />
        {!hasCamera && (
          <img
            src="https://images.unsplash.com/photo-1542273917363-3b1817f69a2d?q=80&w=2074&auto=format&fit=crop"
            alt="Forest Camera Feed Fallback"
            className="w-full h-full object-cover transition-transform duration-100 ease-out"
            style={{ 
              transform: `scale(${zoom})`,
              filter: `grayscale(20%) brightness(${0.4 + Math.log2(iso / 100) * 0.25}) ${focusMode === 'manual' && Math.abs(focusDistance - 50) > 0 ? `blur(${Math.abs(focusDistance - 50) / 10}px)` : ''}`.trim()
            }}
          />
        )}
      </div>

      {/* Hidden canvas for capturing photos */}
      <canvas ref={canvasRef} className="hidden" />
      <canvas ref={accumulateCanvasRef} className="hidden" />

      {/* Capturing Indicator */}
      {isCapturing && (
        <div className="absolute top-32 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 bg-black/50 px-4 py-2 rounded-full backdrop-blur-md">
          <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse"></div>
          <span className="text-white text-xs font-bold tracking-widest">CAPTURING</span>
        </div>
      )}

      {/* Full Screen Grid Lines */}
      <div className="absolute inset-0 z-10 pointer-events-none">
        {/* Horizontal Center Line */}
        <div className="absolute top-1/2 left-0 w-full h-[1px] bg-white/40 -translate-y-1/2"></div>
        {/* Vertical Center Line */}
        <div className="absolute top-0 left-1/2 h-full w-[1px] bg-white/40 -translate-x-1/2"></div>
      </div>

      {/* Center Focus Reticle */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none">
        <div className="w-32 h-32 border-[1.5px] border-white rounded-2xl flex items-center justify-center">
          {/* Center Dot */}
          <div className="w-2.5 h-2.5 bg-white rounded-full shadow-[0_0_8px_rgba(255,255,255,0.8)]"></div>
        </div>
      </div>

      {/* Top Navigation Bar */}
      <div className="absolute top-0 left-0 w-full px-6 py-12 flex justify-between items-start z-30">
        <div className="flex gap-4">
          <button 
            onClick={() => setShowSettings(true)}
            className="w-12 h-12 rounded-full bg-black/40 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-lg hover:bg-black/60 transition-all"
          >
            <Settings size={20} strokeWidth={2.5} />
          </button>
          <button className="w-12 h-12 rounded-full bg-black/40 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-lg hover:bg-black/60 transition-all">
            <Zap size={20} strokeWidth={2.5} fill="currentColor" />
          </button>
          <button className="w-12 h-12 rounded-full bg-black/40 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-lg hover:bg-black/60 transition-all">
            <SwitchCamera size={20} strokeWidth={2.5} />
          </button>
        </div>
        <button 
          onClick={() => setShowGallery(true)}
          className="w-12 h-12 rounded-full overflow-hidden border border-white/20 shadow-lg hover:scale-105 transition-transform bg-black/50 flex items-center justify-center"
        >
          <img
            src={lastCapture || "https://images.unsplash.com/photo-1542273917363-3b1817f69a2d?q=80&w=200&auto=format&fit=crop"}
            alt="Gallery Thumbnail"
            className="w-full h-full object-cover"
          />
        </button>
      </div>

      {/* Left Slider (ISO) */}
      <div className="absolute left-12 top-1/2 -translate-y-1/2 h-96 flex flex-col items-center justify-center z-30">
        <div className="relative h-full w-12 flex items-center justify-center">
          {/* Invisible Interactive Input */}
          <input
            type="range"
            min="100"
            max="19200"
            step="100"
            value={iso}
            onChange={(e) => setIso(parseInt(e.target.value))}
            className="absolute w-96 h-12 -rotate-90 opacity-0 cursor-pointer z-10"
          />
          {/* Visual Track */}
          <div className="absolute top-0 bottom-0 w-[2px] bg-white/30 pointer-events-none"></div>
          {/* Visual Thumb */}
          <div 
            className="absolute left-1/2 w-8 h-8 bg-white rounded-full shadow-lg pointer-events-none transition-transform"
            style={{ 
              bottom: `${((iso - 100) / 19100) * 100}%`,
              transform: 'translate(-50%, 50%)'
            }}
          ></div>
        </div>
        <span className="absolute -bottom-8 text-[10px] font-bold text-white/80 tracking-widest uppercase">
          ISO {iso}
        </span>
      </div>

      {/* Focus Slider (Only visible in Manual mode) */}
      <div className={`absolute left-28 top-1/2 -translate-y-1/2 h-96 flex flex-col items-center justify-center z-30 transition-opacity duration-300 ${focusMode === 'manual' ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <div className="relative h-full w-12 flex items-center justify-center">
          {/* Invisible Interactive Input */}
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={focusDistance}
            onChange={(e) => setFocusDistance(parseFloat(e.target.value))}
            className="absolute w-96 h-12 -rotate-90 opacity-0 cursor-pointer z-10"
          />
          {/* Visual Track */}
          <div className="absolute top-0 bottom-0 w-[2px] bg-white/30 pointer-events-none"></div>
          {/* Visual Thumb */}
          <div 
            className="absolute left-1/2 w-8 h-8 bg-white rounded-full shadow-lg pointer-events-none transition-transform"
            style={{ 
              bottom: `${focusDistance}%`,
              transform: 'translate(-50%, 50%)'
            }}
          ></div>
        </div>
        <span className="absolute -bottom-8 text-[10px] font-bold text-white/80 tracking-widest uppercase">
          F {focusDistance.toFixed(0)}
        </span>
      </div>

      {/* Right Slider (Zoom) */}
      <div className="absolute right-12 top-1/2 -translate-y-1/2 h-96 flex flex-col items-center justify-center z-30">
        <div className="relative h-full w-12 flex items-center justify-center">
          {/* Invisible Interactive Input */}
          <input
            type="range"
            min="1"
            max="5"
            step="0.1"
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            className="absolute w-96 h-12 -rotate-90 opacity-0 cursor-pointer z-10"
          />
          {/* Visual Track */}
          <div className="absolute top-0 bottom-0 w-[2px] bg-white/30 pointer-events-none"></div>
          {/* Visual Thumb */}
          <div 
            className="absolute left-1/2 w-8 h-8 bg-white rounded-full shadow-lg pointer-events-none transition-transform"
            style={{ 
              bottom: `${((zoom - 1) / 4) * 100}%`,
              transform: 'translate(-50%, 50%)'
            }}
          ></div>
        </div>
        <span className="absolute -bottom-8 text-[10px] font-bold text-white/80 tracking-widest uppercase">
          {zoom.toFixed(1)}X
        </span>
      </div>

      {/* Bottom Controls Area */}
      <div className="absolute bottom-0 left-0 w-full h-64 z-30">
        {/* Connecting Lines SVG */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
          {/* Left line */}
          <line x1="20%" y1="65%" x2="50%" y2="75%" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
          {/* Right line */}
          <line x1="80%" y1="65%" x2="50%" y2="75%" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
        </svg>

        <div className="absolute inset-0 flex justify-between items-end px-12 pb-16">
          {/* Left Button (AF/MF Toggle) */}
          <div className="relative flex flex-col items-center w-1/4">
            <button 
              onClick={() => setFocusMode(focusMode === 'auto' ? 'manual' : 'auto')}
              className={`w-12 h-12 rounded-full bg-black/40 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-lg hover:bg-black/60 transition-all ${focusMode === 'manual' ? 'text-[#ff9a55]' : 'text-white'}`}
            >
              <span className="text-[12px] font-bold tracking-wider">{focusMode === 'auto' ? 'AF' : 'MF'}</span>
            </button>
          </div>

          {/* Center Shutter Button */}
          <div className="relative flex flex-col items-center w-2/4 pb-4">
            <button 
              onClick={handleShutter}
              className={`w-[88px] h-[88px] rounded-[32px] shadow-[0_15px_30px_rgba(0,0,0,0.4),inset_0_-8px_12px_rgba(0,0,0,0.3),inset_0_8px_12px_rgba(255,255,255,0.5)] flex items-center justify-center hover:brightness-110 active:scale-95 transition-all ${isCapturing ? 'bg-red-500' : 'bg-gradient-to-br from-[#ff9a55] to-[#e65c00]'}`}
            >
              <div className="w-10 h-10 rounded-full border-[2.5px] border-white flex items-center justify-center pointer-events-none">
                {isCapturing ? (
                  <div className="w-4 h-4 bg-white rounded-sm"></div>
                ) : (
                  <div className="w-3 h-3 bg-white rounded-full"></div>
                )}
              </div>
            </button>
          </div>

          {/* Right Button (LIGHT PAINTING) */}
          <div className="relative flex flex-col items-center w-1/4">
            <button 
              onClick={() => setIsLightPainting(!isLightPainting)}
              className={`w-12 h-12 rounded-full bg-black/40 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-lg hover:bg-black/60 transition-all ${isLightPainting ? 'text-[#ff9a55]' : 'text-white'}`}
            >
              <span className="text-[9px] font-bold tracking-wider text-center leading-tight whitespace-pre-line">{isLightPainting ? 'LIGHT\nON' : 'LIGHT\nOFF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
