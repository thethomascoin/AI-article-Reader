/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { GoogleGenAI, Modality } from "@google/genai";
import { 
  Play, 
  Square, 
  Volume2, 
  Type as TypeIcon, 
  Loader2, 
  Download,
  History,
  Trash2,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Initialize Gemini API
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

interface AudioHistoryItem {
  id: string;
  text: string;
  audioUrl: string;
  timestamp: number;
}

export default function App() {
  const [text, setText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [history, setHistory] = useState<AudioHistoryItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const generateAudio = async () => {
    if (!text.trim()) return;

    setIsGenerating(true);
    setError(null);
    setAudioUrl(null);

    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: `Say clearly and naturally: ${text}` }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      
      if (base64Audio) {
        const blob = base64ToBlob(base64Audio, 'audio/pcm');
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        
        // Add to history
        const newItem: AudioHistoryItem = {
          id: crypto.randomUUID(),
          text: text.slice(0, 100) + (text.length > 100 ? '...' : ''),
          audioUrl: url,
          timestamp: Date.now(),
        };
        setHistory(prev => [newItem, ...prev]);
      } else {
        throw new Error('No audio data received from the model.');
      }
    } catch (err) {
      console.error('Generation error:', err);
      setError('Failed to generate audio. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const base64ToBlob = (base64: string, mimeType: string) => {
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    
    // The Gemini TTS model returns raw PCM data at 24kHz.
    // To play it in a standard audio element, we should ideally wrap it in a WAV header
    // or use the Web Audio API to play raw PCM.
    // For simplicity and compatibility with <audio>, we'll wrap it in a basic WAV header.
    return createWavBlob(byteArray, 24000);
  };

  const createWavBlob = (pcmData: Uint8Array, sampleRate: number) => {
    const header = new ArrayBuffer(44);
    const view = new DataView(header);

    // RIFF identifier
    writeString(view, 0, 'RIFF');
    // file length
    view.setUint32(4, 36 + pcmData.length, true);
    // RIFF type
    writeString(view, 8, 'WAVE');
    // format chunk identifier
    writeString(view, 12, 'fmt ');
    // format chunk length
    view.setUint32(16, 16, true);
    // sample format (raw)
    view.setUint16(20, 1, true);
    // channel count
    view.setUint16(22, 1, true);
    // sample rate
    view.setUint32(24, sampleRate, true);
    // byte rate (sample rate * block align)
    view.setUint32(28, sampleRate * 2, true);
    // block align (channel count * bytes per sample)
    view.setUint16(32, 2, true);
    // bits per sample
    view.setUint16(34, 16, true);
    // data chunk identifier
    writeString(view, 36, 'data');
    // data chunk length
    view.setUint32(40, pcmData.length, true);

    const blob = new Blob([header, pcmData], { type: 'audio/wav' });
    return blob;
  };

  const writeString = (view: DataView, offset: number, string: string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  };

  const clearHistory = () => {
    history.forEach(item => URL.revokeObjectURL(item.audioUrl));
    setHistory([]);
  };

  const deleteHistoryItem = (id: string) => {
    const item = history.find(h => h.id === id);
    if (item) URL.revokeObjectURL(item.audioUrl);
    setHistory(prev => prev.filter(h => h.id !== id));
  };

  return (
    <div className="min-h-screen bg-neutral-98 flex flex-col items-center py-12 px-4 sm:px-6 lg:px-8">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-3xl space-y-8"
      >
        {/* Header */}
        <div className="text-center space-y-2">
          <motion.div
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary-40 text-white mb-4 shadow-lg shadow-primary-40/20"
          >
            <Volume2 size={32} />
          </motion.div>
          <h1 className="text-4xl font-bold tracking-tight text-neutral-10">Text-to-Audio</h1>
          <p className="text-lg text-secondary-40 max-w-lg mx-auto">
            Convert your thoughts into natural speech with AI-powered synthesis.
          </p>
        </div>

        {/* Main Input Area */}
        <div className="bg-white rounded-3xl shadow-xl shadow-neutral-90/50 p-6 md:p-8 border border-neutral-90">
          <div className="space-y-6">
            <div className="relative">
              <div className="absolute top-4 left-4 text-primary-40">
                <TypeIcon size={20} />
              </div>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Enter the text you want to convert to audio..."
                className="w-full h-48 pl-12 pr-4 py-4 bg-neutral-95 border-none rounded-2xl focus:ring-2 focus:ring-primary-40 transition-all resize-none text-lg placeholder:text-neutral-10/40"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <button
                onClick={generateAudio}
                disabled={isGenerating || !text.trim()}
                className="flex-1 bg-primary-40 hover:bg-primary-50 disabled:bg-neutral-90 disabled:cursor-not-allowed text-white font-semibold py-4 px-6 rounded-2xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary-40/20 active:scale-95"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="animate-spin" size={20} />
                    Generating...
                  </>
                ) : (
                  <>
                    <Play size={20} fill="currentColor" />
                    Generate Audio
                  </>
                )}
              </button>
              
              {audioUrl && (
                <motion.div
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex-1"
                >
                  <audio 
                    ref={audioRef}
                    src={audioUrl} 
                    controls 
                    autoPlay
                    className="w-full h-[56px]"
                  />
                </motion.div>
              )}
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-red-50 border border-red-100 text-red-600 p-4 rounded-xl flex items-center gap-3"
                >
                  <AlertCircle size={20} />
                  <p className="text-sm font-medium">{error}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* History Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2 text-neutral-10/60 font-semibold">
              <History size={18} />
              <h2>Recent Generations</h2>
            </div>
            {history.length > 0 && (
              <button 
                onClick={clearHistory}
                className="text-sm text-red-500 hover:text-red-600 font-medium flex items-center gap-1 transition-colors"
              >
                <Trash2 size={14} />
                Clear All
              </button>
            )}
          </div>

          <div className="grid gap-4">
            <AnimatePresence mode="popLayout">
              {history.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-center py-12 bg-neutral-95/50 rounded-3xl border-2 border-dashed border-neutral-90"
                >
                  <p className="text-neutral-10/40 font-medium">No recent audio generations yet.</p>
                </motion.div>
              ) : (
                history.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="bg-white p-4 rounded-2xl border border-neutral-90 flex items-center gap-4 group hover:shadow-md transition-all"
                  >
                    <div className="w-10 h-10 rounded-full bg-primary-95 text-primary-40 flex items-center justify-center flex-shrink-0">
                      <Volume2 size={18} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-neutral-10 truncate">{item.text}</p>
                      <p className="text-xs text-neutral-10/40">
                        {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => {
                          if (audioRef.current) {
                            audioRef.current.src = item.audioUrl;
                            audioRef.current.play();
                          }
                        }}
                        className="p-2 text-primary-40 hover:bg-primary-95 rounded-lg transition-colors"
                        title="Play"
                      >
                        <Play size={18} fill="currentColor" />
                      </button>
                      <a 
                        href={item.audioUrl} 
                        download={`speech-${item.id.slice(0, 8)}.wav`}
                        className="p-2 text-secondary-40 hover:bg-neutral-95 rounded-lg transition-colors"
                        title="Download"
                      >
                        <Download size={18} />
                      </a>
                      <button 
                        onClick={() => deleteHistoryItem(item.id)}
                        className="p-2 text-red-400 hover:bg-red-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                        title="Delete"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>

      {/* Footer Decoration */}
      <div className="fixed bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-primary-40 via-primary-90 to-primary-40 opacity-20" />
    </div>
  );
}
