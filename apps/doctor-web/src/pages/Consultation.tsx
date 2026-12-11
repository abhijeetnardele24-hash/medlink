import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  VideoOff,
  MicOff,
  MessageSquare,
  FileText,
  ScreenShare,
  PanelRightOpen,
  PanelRightClose,
  ClipboardCheck,
  PhoneCall,
} from 'lucide-react';
import { useWebRTC } from '../hooks/useWebRTC';
import { ChatBox } from '../components/ChatBox';
import { PrescribeModal } from '../components/PrescribeModal';
import { ConsultationSummaryModal } from '../components/ConsultationSummaryModal';
import { MeetingControls } from '../components/MeetingControls';
import { DeviceSettingsModal } from '../components/DeviceSettingsModal';
import { WebRTCDebugger } from '../components/WebRTCDebugger';
import { useAuth } from '../contexts/AuthContext';
import { formatDoctorName, getInitials } from '../lib/formatters';

export const Consultation: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const {
    localStream,
    remoteStream,
    isConnected,
    error,
    connectionQuality,
    remoteConnectionQuality,
    startCall,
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

    endMeetingForAll,
    pc,
    socket,
  } = useWebRTC(id || null);

  const [isSidePanelOpen, setIsSidePanelOpen] = useState(false);
  const [sideTab, setSideTab] = useState<'actions' | 'chat'>('actions');
  const [isPrescribeOpen, setIsPrescribeOpen] = useState(false);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isBlurActive, setIsBlurActive] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [ringSent, setRingSent] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (connectionQuality === 'async-chat' || connectionQuality === 'offline') {
      setSideTab('chat');
      setIsSidePanelOpen(true);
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
            Please verify camera and microphone permissions in your browser settings.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="min-h-[44px] px-6 py-2.5 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold border-0 cursor-pointer"
          >
            Return to Today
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
        {/* Remote Stream */}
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
                PT
              </div>
              <div>
                <h2 className="text-[20px] sm:text-[22px] font-semibold text-white">
                  {remoteVideoOff ? 'Patient camera is off' : 'Waiting for patient to join'}
                </h2>
                <p className="text-[14px] text-[#BCCCDC] mt-1">
                  {remoteVideoOff
                    ? 'Audio connection remains active'
                    : 'Ring the patient to send a live call notification.'}
                </p>
              </div>
              {!isConnected && (
                <button
                  type="button"
                  onClick={() => {
                    startCall();
                    setRingSent(true);
                    setTimeout(() => setRingSent(false), 5000);
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[14px] inline-flex items-center gap-2 border-0 cursor-pointer"
                >
                  <PhoneCall size={16} /> {ringSent ? 'Ringing Patient...' : 'Ring Patient'}
                </button>
              )}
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
                  Clinical Consultation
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
                        remoteConnectionQuality ? ` · Patient: ${remoteConnectionQuality}` : ''
                      }`
                    : 'Connecting to encrypted room...'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(isScreenSharing || remoteScreenSharing) && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#2563EB]/20 border border-[#2563EB]/40 text-[#93C5FD] text-[12px] font-medium">
                <ScreenShare size={14} />
                {isScreenSharing ? 'Sharing screen' : 'Patient sharing'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setIsSidePanelOpen((v) => !v)}
              aria-label={isSidePanelOpen ? 'Close clinical side panel' : 'Open clinical side panel'}
              className="min-h-[40px] px-3 rounded-[8px] bg-white/10 hover:bg-white/15 text-white text-[13px] font-medium inline-flex items-center gap-2 border border-white/10 cursor-pointer"
            >
              {isSidePanelOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
              <span className="hidden sm:inline">Clinical Panel</span>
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
              <span className="text-[13px] font-semibold">
                {getInitials(profile?.fullName)}
              </span>
              <span className="text-[11px]">Camera off</span>
            </div>
          )}
          <div className="absolute bottom-1.5 left-2 flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-white bg-black/65 px-1.5 py-0.5 rounded-[4px] truncate max-w-[110px]">
              {formatDoctorName(profile?.fullName)}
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
            isChatOpen={isSidePanelOpen && sideTab === 'chat'}
            onToggleChat={() => {
              if (isSidePanelOpen && sideTab === 'chat') {
                setIsSidePanelOpen(false);
              } else {
                setSideTab('chat');
                setIsSidePanelOpen(true);
              }
            }}
            onOpenPrescribe={() => setIsPrescribeOpen(true)}
            onEndCall={() => navigate('/')}
            onEndMeetingForAll={endMeetingForAll}
            isDoctor={true}
          />
        </div>
      </div>

      {/* Collapsible Clinical Side Panel */}
      {isSidePanelOpen && (
        <aside className="fixed inset-y-0 right-0 z-30 w-full sm:w-[360px] md:static bg-white border-l border-[#D9E2EC] flex flex-col text-[#102A43]">
          <div className="h-14 px-4 border-b border-[#D9E2EC] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSideTab('actions')}
                className={`px-3 py-1.5 rounded-[8px] text-[13px] font-semibold border-0 cursor-pointer ${
                  sideTab === 'actions'
                    ? 'bg-[#EFF6FF] text-[#2563EB]'
                    : 'bg-transparent text-[#627D98] hover:text-[#102A43]'
                }`}
              >
                Clinical Tools
              </button>
              <button
                type="button"
                onClick={() => setSideTab('chat')}
                className={`px-3 py-1.5 rounded-[8px] text-[13px] font-semibold border-0 cursor-pointer ${
                  sideTab === 'chat'
                    ? 'bg-[#EFF6FF] text-[#2563EB]'
                    : 'bg-transparent text-[#627D98] hover:text-[#102A43]'
                }`}
              >
                Chat
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsSidePanelOpen(false)}
              aria-label="Close panel"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-[#627D98] hover:bg-[#EAF0F5] border-0 bg-transparent cursor-pointer"
            >
              <PanelRightClose size={18} />
            </button>
          </div>

          {sideTab === 'actions' ? (
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <button
                type="button"
                onClick={() => setIsPrescribeOpen(true)}
                className="w-full p-4 bg-[#E6F4F2] hover:bg-[#D5ECE8] border border-[#B2DFDA] rounded-[10px] flex items-start gap-3 text-left transition-colors cursor-pointer"
              >
                <FileText size={18} className="text-[#0F8F83] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[14px] font-semibold text-[#102A43]">
                    Issue Prescription
                  </div>
                  <div className="text-[13px] text-[#334E68]">
                    Write medications, diagnosis & clinical notes
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setIsSummaryOpen(true)}
                className="w-full p-4 bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-[10px] flex items-start gap-3 text-left transition-colors cursor-pointer"
              >
                <ClipboardCheck size={18} className="text-[#2563EB] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[14px] font-semibold text-[#102A43]">
                    Consultation Summary
                  </div>
                  <div className="text-[13px] text-[#334E68]">
                    Generate, review & approve patient visit summary
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSideTab('chat')}
                className="w-full p-4 bg-[#F4F7FA] hover:bg-[#EAF0F5] border border-[#D9E2EC] rounded-[10px] flex items-start gap-3 text-left transition-colors cursor-pointer"
              >
                <MessageSquare size={18} className="text-[#334E68] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[14px] font-semibold text-[#102A43]">
                    Patient Chat
                  </div>
                  <div className="text-[13px] text-[#627D98]">
                    Send text messages or follow-up instructions
                  </div>
                </div>
              </button>
            </div>
          ) : (
            <div className="flex-1 overflow-hidden p-3">
              {id && <ChatBox encounterId={id} />}
            </div>
          )}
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

      {isPrescribeOpen && id && profile?.id && (
        <PrescribeModal
          encounterId={id}
          doctorId={profile.id}
          onClose={() => setIsPrescribeOpen(false)}
          onSuccess={() => {
            setIsPrescribeOpen(false);
            navigate('/');
          }}
        />
      )}

      {isSummaryOpen && id && (
        <ConsultationSummaryModal
          encounterId={id}
          onClose={() => setIsSummaryOpen(false)}
        />
      )}
    </div>
  );
};
