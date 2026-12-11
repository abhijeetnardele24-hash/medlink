import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  VideoOff,
  MicOff,
  PanelRightOpen,
  PanelRightClose,
  ScreenShare,
} from 'lucide-react';
import { useWebRTC } from '../hooks/useWebRTC';
import { ChatBox } from '../components/ChatBox';
import { MeetingControls } from '../components/MeetingControls';
import { DeviceSettingsModal } from '../components/DeviceSettingsModal';
import { WebRTCDebugger } from '../components/WebRTCDebugger';
import { useTranslation } from 'react-i18next';

export const Consultation: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const {
    localStream,
    remoteStream,
    isConnected,
    error,
    connectionQuality,
    remoteConnectionQuality,
    endMeetingReason,

    isAudioMuted,
    isVideoOff,
    toggleAudio,
    toggleVideo,
    remoteVideoOff,
    audioLevel,

    isScreenSharing,
    remoteScreenSharing,
    startScreenShare,
    stopScreenShare,

    audioInputDevices,
    videoInputDevices,
    audioOutputDevices,
    selectedCameraId,
    selectedMicId,
    selectedSpeakerId,
    switchCamera,
    switchMicrophone,
    switchAudioOutput,
    pc,
    socket,
  } = useWebRTC(id || null);

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isBlurActive, setIsBlurActive] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (connectionQuality === 'async-chat' || connectionQuality === 'offline') {
      setIsChatOpen(true);
    }
  }, [connectionQuality]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    if (isConnected) {
      timer = setInterval(() => setCallDuration((prev) => prev + 1), 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isConnected]);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (localVideoRef.current && localStream && !isVideoOff) {
      if (localVideoRef.current.srcObject !== localStream) {
        localVideoRef.current.srcObject = localStream;
      }
      localVideoRef.current.play().catch(() => {});
    }
  }, [isVideoOff, localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.play().catch((e) => console.error('Error playing remote video:', e));
    }
  }, [remoteStream]);

  useEffect(() => {
    if (endMeetingReason) {
      alert(endMeetingReason);
      navigate('/');
    }
  }, [endMeetingReason, navigate]);

  const formatTimer = (secs: number) => {
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (hrs > 0) {
      return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${s
        .toString()
        .padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (error) {
    return (
      <div className="min-h-screen bg-[#0B1622] p-6 flex items-center justify-center">
        <div className="bg-[#102A43] border border-[#334E68] text-center p-8 rounded-[14px] max-w-md w-full">
          <div className="w-14 h-14 rounded-[12px] bg-[#C2413B]/20 text-[#FCA5A5] flex items-center justify-center mx-auto mb-4">
            <VideoOff size={28} />
          </div>
          <h1 className="text-[20px] font-bold text-white mb-2">{error}</h1>
          <p className="text-[14px] text-[#BCCCDC] mb-6">
            {t('consultation.permissionError') ||
              'Please check camera and microphone permissions in your browser.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="min-h-[44px] px-6 py-2.5 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold border-0 cursor-pointer"
          >
            {t('consultation.goBack') || 'Return Home'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-[#0B1622] flex overflow-hidden select-none">
      <WebRTCDebugger
        pc={pc as any}
        localStream={localStream}
        remoteStream={remoteStream}
        socket={socket}
      />

      {/* Primary Video Stage */}
      <div className="relative flex-1 flex flex-col min-w-0">
        <div className="absolute inset-0 bg-[#07111B] flex items-center justify-center">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            style={{ display: remoteStream && !remoteVideoOff ? 'block' : 'none' }}
            className="w-full h-full object-cover"
          />

          {(!remoteStream || remoteVideoOff) && (
            <div className="text-center px-6 flex flex-col items-center gap-4">
              <div className="w-20 h-20 rounded-[14px] bg-[#102A43] border border-[#334E68] flex items-center justify-center text-[#93C5FD] text-[24px] font-bold">
                DR
              </div>
              <div>
                <h2 className="text-[20px] sm:text-[22px] font-semibold text-white">
                  {remoteVideoOff
                    ? 'Doctor camera is off'
                    : t('consultation.waitingForDoctor') || 'Waiting for doctor to connect'}
                </h2>
                <p className="text-[14px] text-[#BCCCDC] mt-1">
                  {remoteVideoOff
                    ? 'Audio consultation in progress'
                    : 'Please stay on this screen. Your clinician has been notified.'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Compact Top Bar */}
        <header className="relative z-20 px-4 sm:px-6 py-3.5 bg-[#0B1622]/85 backdrop-blur-sm border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-[8px] bg-[#2563EB] text-white font-bold text-[13px] flex items-center justify-center shrink-0">
              M
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="text-[15px] font-semibold text-white truncate">
                  {t('consultation.title') || 'Video Consultation'}
                </span>
                {isConnected && (
                  <span className="px-2 py-0.5 rounded-[6px] bg-white/10 text-[12px] font-mono tabular-nums text-white">
                    {formatTimer(callDuration)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[12px] text-[#BCCCDC]">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    connectionQuality === 'offline'
                      ? 'bg-[#C2413B]'
                      : isConnected
                      ? connectionQuality === 'good'
                        ? 'bg-[#16866A]'
                        : 'bg-[#C77800]'
                      : 'bg-[#2563EB]'
                  }`}
                />
                <span className="truncate">
                  {connectionQuality === 'offline'
                    ? 'Offline mode — messages queued locally'
                    : isConnected
                    ? `Connected (${connectionQuality})${
                        remoteConnectionQuality ? ` · Doctor: ${remoteConnectionQuality}` : ''
                      }`
                    : t('consultation.connecting') || 'Connecting...'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(isScreenSharing || remoteScreenSharing) && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#2563EB]/20 border border-[#2563EB]/40 text-[#93C5FD] text-[12px] font-medium">
                <ScreenShare size={14} />
                {isScreenSharing ? 'Sharing screen' : 'Doctor sharing'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setIsChatOpen((v) => !v)}
              aria-label={isChatOpen ? 'Close chat panel' : 'Open chat panel'}
              className="min-h-[40px] px-3 rounded-[8px] bg-white/10 hover:bg-white/15 text-white text-[13px] font-medium inline-flex items-center gap-2 border border-white/10 cursor-pointer"
            >
              {isChatOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
              <span className="hidden sm:inline">Chat</span>
            </button>
          </div>
        </header>

        {/* Local PiP Video */}
        <div className="absolute bottom-24 right-4 sm:right-6 z-20 w-32 sm:w-52 aspect-video bg-[#102A43] rounded-[12px] overflow-hidden border border-white/20 shadow-xl">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            style={{ display: isVideoOff ? 'none' : 'block' }}
            className={`w-full h-full object-cover -scale-x-100 ${
              isBlurActive ? 'filter blur-[3px]' : ''
            }`}
          />
          {isVideoOff && (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1 bg-[#102A43] text-[#BCCCDC]">
              <span className="text-[13px] font-semibold">You</span>
              <span className="text-[11px]">Camera off</span>
            </div>
          )}
          <div className="absolute bottom-1.5 left-2 flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-white bg-black/65 px-1.5 py-0.5 rounded-[4px]">
              You
            </span>
            {isAudioMuted && (
              <span className="p-1 rounded-[4px] bg-[#C2413B] text-white">
                <MicOff size={10} />
              </span>
            )}
          </div>
        </div>

        {/* Centered Meeting Controls Dock */}
        <div className="mt-auto relative z-20 pb-5 px-3 flex justify-center pointer-events-none">
          <MeetingControls
            isAudioMuted={isAudioMuted}
            isVideoOff={isVideoOff}
            onToggleAudio={toggleAudio}
            onToggleVideo={toggleVideo}
            audioLevel={audioLevel}
            isScreenSharing={isScreenSharing}
            onToggleScreenShare={isScreenSharing ? stopScreenShare : startScreenShare}
            onToggleSettings={() => setIsSettingsOpen(true)}
            isChatOpen={isChatOpen}
            onToggleChat={() => setIsChatOpen(!isChatOpen)}
            onEndCall={() => navigate('/')}
          />
        </div>
      </div>

      {/* Collapsible Chat Side Panel */}
      {isChatOpen && (
        <aside className="fixed inset-y-0 right-0 z-30 w-full sm:w-[360px] md:static bg-white border-l border-[#D9E2EC] flex flex-col text-[#102A43]">
          <div className="h-14 px-4 border-b border-[#D9E2EC] flex items-center justify-between shrink-0">
            <span className="text-[14px] font-semibold text-[#102A43]">Consultation Chat</span>
            <button
              type="button"
              onClick={() => setIsChatOpen(false)}
              aria-label="Close chat panel"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-[#627D98] hover:bg-[#EAF0F5] border-0 bg-transparent cursor-pointer"
            >
              <PanelRightClose size={18} />
            </button>
          </div>
          <div className="flex-1 overflow-hidden p-3">
            {id && <ChatBox encounterId={id} />}
          </div>
        </aside>
      )}

      <DeviceSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        audioInputDevices={audioInputDevices}
        videoInputDevices={videoInputDevices}
        audioOutputDevices={audioOutputDevices}
        selectedCameraId={selectedCameraId}
        selectedMicId={selectedMicId}
        selectedSpeakerId={selectedSpeakerId}
        onSwitchCamera={switchCamera}
        onSwitchMicrophone={switchMicrophone}
        onSwitchAudioOutput={switchAudioOutput}
        audioLevel={audioLevel}
        isBlurActive={isBlurActive}
        onToggleBlur={() => setIsBlurActive(!isBlurActive)}
      />
    </div>
  );
};
