import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { auth } from '../lib/firebase';
import { api, API_ORIGIN } from '../lib/api';

// Global socket ref for chat and meeting components
export const socketRef: { current: Socket | null } = { current: null };

export interface FloatingReaction {
  id: string;
  emoji: string;
  senderName: string;
  createdAt: number;
}

export interface WhiteboardStroke {
  color: string;
  size: number;
  isEraser?: boolean;
  points: { x: number; y: number }[];
}

export const useWebRTC = (encounterId: string | null) => {
  // Streams & Connection
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionQuality, setConnectionQuality] = useState<'good' | 'poor' | 'audio-only' | 'async-chat' | 'offline'>(
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'good'
  );
  const [remoteConnectionQuality, setRemoteConnectionQuality] = useState<'good' | 'poor' | 'audio-only' | 'async-chat' | 'offline' | null>(null);
  const autoPausedVideoRef = useRef(false);
  const [endMeetingReason, setEndMeetingReason] = useState<string | null>(null);

  // Hardware Controls
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [remoteAudioMuted, setRemoteAudioMuted] = useState(false);
  const [remoteVideoOff, setRemoteVideoOff] = useState(false);
  const [audioLevel, setAudioLevel] = useState<number>(0);

  // Screen Sharing
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteScreenSharing, setRemoteScreenSharing] = useState(false);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const originalVideoTrackRef = useRef<MediaStreamTrack | null>(null);

  // Meeting Interactive Tools
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [remoteHandRaised, setRemoteHandRaised] = useState(false);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [whiteboardStrokes, setWhiteboardStrokes] = useState<WhiteboardStroke[]>([]);

  // Devices
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoInputDevices, setVideoInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputDevices, setAudioOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>('');

  // Recording (Local + Cloud)
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<BlobPart[]>([]);
  const recordingTimerRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Internal WebRTC Refs
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const canonicalRoomIdRef = useRef<string | null>(encounterId);
  const qualityScore = useRef(5);
  const isRestartingIce = useRef(false);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Fetch Available Audio/Video Devices
  const refreshDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setAudioInputDevices(devices.filter(d => d.kind === 'audioinput'));
      setVideoInputDevices(devices.filter(d => d.kind === 'videoinput'));
      setAudioOutputDevices(devices.filter(d => d.kind === 'audiooutput'));
    } catch (err) {
      console.warn("Failed to enumerate devices", err);
    }
  }, []);

  // Initialize WebRTC and Sockets
  useEffect(() => {
    if (!encounterId) return;

    let isMounted = true;

    const init = async () => {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
          });
        } catch (mediaErr) {
          console.warn("Camera failed, falling back to audio-only", mediaErr);
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
            });
          } catch (audioErr) {
            console.warn("Audio failed too! Using fake virtual stream.", audioErr);
            const canvas = document.createElement("canvas");
            canvas.width = 1280;
            canvas.height = 720;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              // Draw first frame synchronously before capture!
              const drawFrame = () => {
                ctx.fillStyle = "#111827";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.fillStyle = "white";
                ctx.font = "48px sans-serif";
                ctx.textAlign = "center";
                ctx.fillText("No Camera/Mic", canvas.width / 2, canvas.height / 2);
                ctx.beginPath();
                ctx.arc(canvas.width / 2, canvas.height / 2 + 80, 10, 0, 2 * Math.PI);
                ctx.fillStyle = Date.now() % 1000 > 500 ? "red" : "gray";
                ctx.fill();
              };
              drawFrame();
              setInterval(drawFrame, 500);
            }
            stream = canvas.captureStream(30);
            
            // Create fake audio
            const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
            const dest = audioCtx.createMediaStreamDestination();
            const oscillator = audioCtx.createOscillator();
            const gainNode = audioCtx.createGain();
            gainNode.gain.value = 0; // Silent
            oscillator.connect(gainNode);
            gainNode.connect(dest);
            oscillator.start();
            stream.addTrack(dest.stream.getAudioTracks()[0]);
          }
        }

        if (!isMounted) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }

        localStreamRef.current = stream;
        setLocalStream(stream);
        originalVideoTrackRef.current = stream.getVideoTracks()[0] || null;

        // Setup Audio Analyser for Local Mic Visualizer
        try {
          const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
          audioContextRef.current = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          analyserRef.current = analyser;

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const updateAudioLevel = () => {
            if (analyserRef.current) {
              analyserRef.current.getByteFrequencyData(dataArray);
              let sum = 0;
              for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
              const avg = sum / dataArray.length;
              setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
            }
            animFrameRef.current = requestAnimationFrame(updateAudioLevel);
          };
          updateAudioLevel();
        } catch (e) {
          console.warn("Could not start audio analyser", e);
        }

        await refreshDevices();

        if (!auth || !auth.currentUser) {
          setError("User not authenticated");
          return;
        }

        // 1. Fetch ICE servers and create RTCPeerConnection BEFORE joining room
        const turnRes = await api.get('/webrtc/credentials');
        const iceConfig = turnRes.data;
        if (!isMounted) return;

        console.log('[Doctor WebRTC] Creating RTCPeerConnection with ICE URLs:', (iceConfig?.iceServers || []).map((s: any) => s.urls));
        const pc = new RTCPeerConnection(iceConfig);
        peerConnectionRef.current = pc;

        const roomIdRef = { current: encounterId };
        canonicalRoomIdRef.current = encounterId;
        const iceCandidateQueue: RTCIceCandidateInit[] = [];

        // 2. Connect Socket.IO and register ALL listeners BEFORE emitting join-encounter
        const token = await auth.currentUser.getIdToken();
        if (!isMounted) {
          pc.close();
          return;
        }
        const socket = io(API_ORIGIN, {
          auth: { token },
          withCredentials: true
        });
        socketRef.current = socket;

        const sendOffer = async (iceRestart = false) => {
          const activeStream = localStreamRef.current;
          if (activeStream) {
            const senders = pc.getSenders();
            activeStream.getTracks().forEach(track => {
              if (!senders.find(s => s.track === track)) {
                pc.addTrack(track, activeStream);
              }
            });
          }
          if (pc.signalingState === 'have-local-offer') {
            console.log('[Doctor WebRTC] Rolling back unanswered local offer before re-offering');
            await pc.setLocalDescription({ type: 'rollback' });
          }
          if (pc.signalingState === 'stable') {
            console.log('[Doctor WebRTC] createOffer started (iceRestart:', iceRestart, ')');
            const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
            await pc.setLocalDescription(offer);
            console.log('[Doctor WebRTC] setLocalDescription completed, emitting webrtc-offer to room:', roomIdRef.current);
            socket.emit('webrtc-offer', { encounterId: roomIdRef.current, offer: pc.localDescription });
          } else {
            console.log('[Doctor WebRTC] Skipped createOffer because signalingState is:', pc.signalingState);
          }
        };

        pc.ontrack = (event) => {
          console.log('[Doctor WebRTC] ontrack fired:', {
            kind: event.track?.kind,
            readyState: event.track?.readyState,
            enabled: event.track?.enabled,
            muted: event.track?.muted,
            streamsCount: event.streams?.length || 0,
          });
          const stream = event.streams?.[0];
          if (stream) {
            setRemoteStream(new MediaStream(stream.getTracks()));
          } else if (event.track) {
            setRemoteStream((prev) => {
              const tracks = prev ? [...prev.getTracks().filter(t => t.id !== event.track.id), event.track] : [event.track];
              return new MediaStream(tracks);
            });
          }
        };

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            const candStr = event.candidate.candidate || '';
            const typeMatch = candStr.match(/typ (\w+)/);
            console.log('[Doctor WebRTC] ICE candidate generated:', typeMatch?.[1] || 'unknown');
            socket.emit('webrtc-ice-candidate', {
              encounterId: roomIdRef.current,
              candidate: event.candidate,
            });
          }
        };

        pc.oniceconnectionstatechange = () => {
          console.log('[Doctor WebRTC] iceConnectionState:', pc.iceConnectionState);
        };

        pc.onsignalingstatechange = () => {
          console.log('[Doctor WebRTC] signalingState:', pc.signalingState);
        };

        pc.onconnectionstatechange = () => {
          console.log('[Doctor WebRTC] connectionState:', pc.connectionState);
          if (pc.connectionState === 'connected') {
            setIsConnected(true);
            isRestartingIce.current = false;
            pc.getStats().then(stats => {
              stats.forEach(report => {
                if (report.type === 'candidate-pair' && report.nominated) {
                  const localCand = stats.get(report.localCandidateId) as any;
                  const remoteCand = stats.get(report.remoteCandidateId) as any;
                  console.log('[Doctor WebRTC] Selected candidate-pair:', {
                    state: report.state,
                    rtt: report.currentRoundTripTime,
                    localType: localCand?.candidateType || 'unknown',
                    remoteType: remoteCand?.candidateType || 'unknown',
                  });
                }
              });
            }).catch(() => {});
          } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
            setIsConnected(false);
            if (!isRestartingIce.current) {
              isRestartingIce.current = true;
              sendOffer(true).catch(() => pc.restartIce());
            }
          }
        };

        socket.on('connect_error', (err) => {
          console.error('[Doctor Socket] Connection error:', err.name, err.message);
          if (isMounted) setError('Failed to connect to call server. Please refresh.');
        });

        socket.on('error', (errMsg: string) => {
          console.error('[Doctor Socket] Server error:', errMsg);
          if (errMsg === 'Unauthorized to join this encounter') {
            console.error('[Doctor Socket] Unauthorized - likely wrong user/appointment combination');
          } else if (isMounted) {
            setError(`Call server error: ${errMsg}`);
          }
        });

        socket.on('joined-encounter', (data: { encounterId: string; peerCount?: number }) => {
          roomIdRef.current = data.encounterId || encounterId;
          canonicalRoomIdRef.current = roomIdRef.current;
          console.log('[Doctor Socket] joined-encounter:', { roomId: roomIdRef.current, peerCount: data.peerCount, socketId: socket.id });
          if ((data.peerCount || 1) > 1) {
            sendOffer().catch(err => console.error('[Doctor WebRTC] Failed initial offer:', err?.name, err?.message));
          }
        });

        socket.on('peer-joined', async (data: any) => {
          console.log('[Doctor Socket] peer-joined:', data);
          try {
            await sendOffer();
          } catch (err: any) {
            console.error('[Doctor WebRTC] Failed to auto-negotiate on peer-joined:', err?.name, err?.message);
          }
        });

        socket.on('webrtc-offer', async ({ offer }) => {
          console.log('[Doctor WebRTC] webrtc-offer received');
          try {
            await pc.setRemoteDescription(offer);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socket.emit('webrtc-answer', { encounterId: roomIdRef.current, answer: pc.localDescription });

            while (iceCandidateQueue.length) {
              const candidate = iceCandidateQueue.shift();
              if (candidate) await pc.addIceCandidate(candidate);
            }
          } catch (err: any) {
            console.error('[Doctor WebRTC] Failed to handle webrtc-offer:', err?.name, err?.message, err);
          }
        });

        socket.on('webrtc-answer', async ({ answer }) => {
          console.log('[Doctor WebRTC] webrtc-answer received, type:', answer?.type);
          try {
            await pc.setRemoteDescription(answer);
            console.log('[Doctor WebRTC] setRemoteDescription(answer) completed');
            while (iceCandidateQueue.length) {
              const candidate = iceCandidateQueue.shift();
              if (candidate) {
                await pc.addIceCandidate(candidate);
                console.log('[Doctor WebRTC] Flushed buffered ICE candidate');
              }
            }
          } catch (err: any) {
            console.error('[Doctor WebRTC] Failed to handle webrtc-answer:', err?.name, err?.message, err);
          }
        });

        socket.on('webrtc-ice-candidate', async ({ candidate }) => {
          try {
            if (candidate) {
              if (pc.remoteDescription && pc.remoteDescription.type) {
                await pc.addIceCandidate(candidate);
                console.log('[Doctor WebRTC] ICE candidate added');
              } else {
                iceCandidateQueue.push(candidate);
                console.log('[Doctor WebRTC] ICE candidate buffered (queue size:', iceCandidateQueue.length, ')');
              }
            }
          } catch (err: any) {
            console.error('[Doctor WebRTC] Error adding ICE candidate:', err?.name, err?.message);
          }
        });

        const joinRoom = () => {
          console.log('[Doctor Socket] Connected:', socket.id, 'Emitting join-encounter:', encounterId);
          socket.emit('join-encounter', encounterId);
        };

        if (socket.connected) {
          joinRoom();
        }
        socket.on('connect', joinRoom);

        // Meeting Signaling Events
        socket.on('screen-share-toggle', ({ isSharing }) => {
          setRemoteScreenSharing(isSharing);
        });

        socket.on('raise-hand', ({ isRaised }) => {
          setRemoteHandRaised(isRaised);
        });

        socket.on('emoji-reaction', ({ emoji, participantName, id }) => {
          const newReaction: FloatingReaction = {
            id: id || Math.random().toString(),
            emoji,
            senderName: participantName || 'Guest',
            createdAt: Date.now()
          };
          setReactions(prev => [...prev.slice(-15), newReaction]);
        });

        socket.on('whiteboard-draw', ({ stroke }) => {
          setWhiteboardStrokes(prev => [...prev, stroke]);
        });

        socket.on('whiteboard-clear', () => {
          setWhiteboardStrokes([]);
        });

        socket.on('media-state-change', ({ isAudioMuted, isVideoOff }) => {
          if (typeof isAudioMuted === 'boolean') setRemoteAudioMuted(isAudioMuted);
          if (typeof isVideoOff === 'boolean') setRemoteVideoOff(isVideoOff);
        });

        socket.on('mute-participant', ({ muteType }) => {
          if (muteType === 'audio') {
            stream.getAudioTracks().forEach(t => (t.enabled = false));
            setIsAudioMuted(true);
          }
        });

        socket.on('end-meeting-all', ({ reason }) => {
          setEndMeetingReason(reason || "Meeting has concluded");
        });

        socket.on('network-mode-change', ({ mode, role }) => {
          if (role === 'patient') {
            setRemoteConnectionQuality(mode);
          }
        });

      } catch (err) {
        console.error('Error accessing media devices:', err);
        setError('Could not access camera or microphone. Please check permissions.');
      }
    };

    init();

    return () => {
      isMounted = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      localStreamRef.current?.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
      audioContextRef.current?.close().catch(() => {});
      screenStreamRef.current?.getTracks().forEach(track => track.stop());
      peerConnectionRef.current?.close();
      socketRef.current?.disconnect();
    };
  }, [encounterId]);

  // Start Call (Doctor rings Patient)
  const startCall = useCallback(async () => {
    if (!peerConnectionRef.current || !socketRef.current || !encounterId) return;
    try {
      const pc = peerConnectionRef.current;
      const activeStream = localStreamRef.current || localStream;
      if (activeStream) {
        const senders = pc.getSenders();
        activeStream.getTracks().forEach(track => {
          if (!senders.find(s => s.track === track)) {
            pc.addTrack(track, activeStream);
          }
        });
      }
      
      const targetRoomId = canonicalRoomIdRef.current || encounterId;
      socketRef.current.emit('ring-patient', { encounterId: targetRoomId });
      if (pc.signalingState === 'have-local-offer') {
        console.log('[Doctor WebRTC] startCall: rolling back unanswered local offer');
        await pc.setLocalDescription({ type: 'rollback' });
      }
      if (pc.signalingState === 'stable') {
        console.log('[Doctor WebRTC] startCall: creating and emitting offer to room:', targetRoomId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socketRef.current.emit('webrtc-offer', { encounterId: targetRoomId, offer: pc.localDescription });
      }
    } catch (err) {
      console.error('Error starting call', err);
    }
  }, [encounterId, localStream]);

  // Toggle Microphone Mute
  const toggleAudio = useCallback(() => {
    if (!localStream) return;
    const newMuted = !isAudioMuted;
    localStream.getAudioTracks().forEach(track => {
      track.enabled = !newMuted;
    });
    setIsAudioMuted(newMuted);
    const roomId = canonicalRoomIdRef.current || encounterId;
    if (roomId && socketRef.current) {
      socketRef.current.emit('media-state-change', {
        encounterId: roomId,
        isAudioMuted: newMuted,
        isVideoOff
      });
    }
  }, [localStream, isAudioMuted, isVideoOff, encounterId]);

  // Toggle Camera On/Off
  const toggleVideo = useCallback(async () => {
    if (!localStream) return;
    const newOff = !isVideoOff;
    
    const videoTracks = localStream.getVideoTracks();
    
    if (videoTracks.length > 0) {
      // We have tracks - simply enable or disable them
      videoTracks.forEach(track => { track.enabled = !newOff; });
      setIsVideoOff(newOff);
    } else if (!newOff) {
      // Turning ON but no video tracks exist - get a new camera or fallback to canvas
      try {
        const vidStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
        });
        const newTrack = vidStream.getVideoTracks()[0];
        newTrack.enabled = true;
        localStream.addTrack(newTrack);
        originalVideoTrackRef.current = newTrack;
        
        // Add to peer connection
        if (peerConnectionRef.current) {
          const senders = peerConnectionRef.current.getSenders();
          const videoSender = senders.find(s => s.track && s.track.kind === 'video');
          if (videoSender) {
            await videoSender.replaceTrack(newTrack);
          } else {
            peerConnectionRef.current.addTrack(newTrack, localStream);
          }
        }
        
        // Force React re-render by creating new stream reference
        setLocalStream(new MediaStream(localStream.getTracks()));
        setIsVideoOff(false);
      } catch (e) {
        console.warn("Could not access camera:", e);
        setIsVideoOff(false); // Still mark as 'on' so placeholder shows
      }
    }
    
    const roomId = canonicalRoomIdRef.current || encounterId;
    if (roomId && socketRef.current) {
      socketRef.current.emit('media-state-change', {
        encounterId: roomId,
        isAudioMuted,
        isVideoOff: newOff
      });
    }
  }, [localStream, isAudioMuted, isVideoOff, encounterId]);

  // Screen Sharing (Google Meet / Zoom style)
  const startScreenShare = useCallback(async () => {
    if (!peerConnectionRef.current || !localStream) return;
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always' } as any,
        audio: false
      });
      screenStreamRef.current = displayStream;
      const screenVideoTrack = displayStream.getVideoTracks()[0];

      // Replace current video track in RTCPeerConnection sender
      const senders = peerConnectionRef.current.getSenders();
      const videoSender = senders.find(s => s.track && s.track.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(screenVideoTrack);
      } else {
        peerConnectionRef.current.addTrack(screenVideoTrack, screenStreamRef.current);
      }

      setIsScreenSharing(true);
      const roomId = canonicalRoomIdRef.current || encounterId;
      if (roomId && socketRef.current) {
        socketRef.current.emit('screen-share-toggle', { encounterId: roomId, isSharing: true });
      }

      // Revert if user clicks Chrome's native "Stop Sharing" floating bar
      screenVideoTrack.onended = () => {
        stopScreenShare();
      };
    } catch (err) {
      console.warn("Screen sharing cancelled or failed", err);
    }
  }, [localStream, encounterId]);

  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(t => t.stop());
      screenStreamRef.current = null;
    }
    if (peerConnectionRef.current) {
      const senders = peerConnectionRef.current.getSenders();
      const videoSender = senders.find(s => s.track && s.track.kind === 'video');
      if (videoSender) {
        if (originalVideoTrackRef.current) {
          await videoSender.replaceTrack(originalVideoTrackRef.current);
        } else {
          peerConnectionRef.current.removeTrack(videoSender);
        }
      }
    }
    setIsScreenSharing(false);
    const roomId = canonicalRoomIdRef.current || encounterId;
    if (roomId && socketRef.current) {
      socketRef.current.emit('screen-share-toggle', { encounterId: roomId, isSharing: false });
    }
  }, [encounterId]);

  // Device Switching
  const switchCamera = useCallback(async (deviceId: string) => {
    if (!deviceId) return;
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: deviceId } }
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (localStream) {
        const oldTrack = localStream.getVideoTracks()[0];
        if (oldTrack) {
          localStream.removeTrack(oldTrack);
          oldTrack.stop();
        }
        localStream.addTrack(newTrack);
      }
      originalVideoTrackRef.current = newTrack;
      if (peerConnectionRef.current && !isScreenSharing) {
        const senders = peerConnectionRef.current.getSenders();
        const videoSender = senders.find(s => s.track && s.track.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(newTrack);
        }
      }
      setSelectedCameraId(deviceId);
    } catch (err) {
      console.error("Failed to switch camera", err);
    }
  }, [localStream, isScreenSharing]);

  const switchMicrophone = useCallback(async (deviceId: string) => {
    if (!deviceId) return;
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: { exact: deviceId } }
      });
      const newTrack = newStream.getAudioTracks()[0];
      if (localStream) {
        const oldTrack = localStream.getAudioTracks()[0];
        if (oldTrack) {
          localStream.removeTrack(oldTrack);
          oldTrack.stop();
        }
        localStream.addTrack(newTrack);
      }
      if (peerConnectionRef.current) {
        const senders = peerConnectionRef.current.getSenders();
        const audioSender = senders.find(s => s.track && s.track.kind === 'audio');
        if (audioSender) {
          await audioSender.replaceTrack(newTrack);
        }
      }
      setSelectedMicId(deviceId);
    } catch (err) {
      console.error("Failed to switch microphone", err);
    }
  }, [localStream]);

  const switchAudioOutput = useCallback(async (deviceId: string) => {
    setSelectedSpeakerId(deviceId);
  }, []);

  // Meeting Interactive Tools
  const toggleRaiseHand = useCallback(() => {
    const next = !isHandRaised;
    setIsHandRaised(next);
    const roomId = canonicalRoomIdRef.current || encounterId;
    if (roomId && socketRef.current) {
      socketRef.current.emit('raise-hand', {
        encounterId: roomId,
        isRaised: next,
        participantName: auth?.currentUser?.displayName || 'Doctor'
      });
    }
  }, [isHandRaised, encounterId]);

  const sendReaction = useCallback((emoji: string) => {
    const roomId = canonicalRoomIdRef.current || encounterId;
    if (roomId && socketRef.current) {
      socketRef.current.emit('emoji-reaction', {
        encounterId: roomId,
        emoji,
        participantName: auth?.currentUser?.displayName || 'Doctor'
      });
    }
  }, [encounterId]);

  const sendWhiteboardStroke = useCallback((stroke: WhiteboardStroke) => {
    setWhiteboardStrokes(prev => [...prev, stroke]);
    const roomId = canonicalRoomIdRef.current || encounterId;
    if (roomId && socketRef.current) {
      socketRef.current.emit('whiteboard-draw', { encounterId: roomId, stroke });
    }
  }, [encounterId]);

  const clearWhiteboard = useCallback(() => {
    setWhiteboardStrokes([]);
    const roomId = canonicalRoomIdRef.current || encounterId;
    if (roomId && socketRef.current) {
      socketRef.current.emit('whiteboard-clear', { encounterId: roomId });
    }
  }, [encounterId]);

  // Host Controls
  const muteRemoteParticipant = useCallback((muteType: 'audio' | 'video' = 'audio') => {
    const roomId = canonicalRoomIdRef.current || encounterId;
    if (roomId && socketRef.current) {
      socketRef.current.emit('mute-participant', { encounterId: roomId, muteType });
    }
  }, [encounterId]);

  const endMeetingForAll = useCallback(() => {
    const roomId = canonicalRoomIdRef.current || encounterId;
    if (roomId && socketRef.current) {
      socketRef.current.emit('end-meeting-all', {
        encounterId: roomId,
        reason: "Consultation ended by Doctor"
      });
    }
  }, [encounterId]);

  // Composite Local + Remote MediaRecorder for Direct Local Download
  const startRecording = useCallback(() => {
    recordingChunksRef.current = [];
    setRecordingBlob(null);

    // Mix Audio (Local + Remote)
    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    audioContextRef.current = audioCtx;
    const dest = audioCtx.createMediaStreamDestination();

    if (localStream && localStream.getAudioTracks().length > 0) {
      const localAudioSource = audioCtx.createMediaStreamSource(localStream);
      localAudioSource.connect(dest);
    }
    if (remoteStream && remoteStream.getAudioTracks().length > 0) {
      const remoteAudioSource = audioCtx.createMediaStreamSource(remoteStream);
      remoteAudioSource.connect(dest);
    }

    // Video Stream (Remote video, or screen share, or local)
    const activeVideoStream = remoteStream || screenStreamRef.current || localStream;
    if (!activeVideoStream) {
      alert("No active video feed to record.");
      return;
    }

    const mixedStream = new MediaStream([
      ...activeVideoStream.getVideoTracks(),
      ...dest.stream.getAudioTracks()
    ]);

    let options = { mimeType: 'video/webm;codecs=h264,opus' };
    if (!MediaRecorder.isTypeSupported(options.mimeType)) {
      options = { mimeType: 'video/webm' };
    }

    try {
      const recorder = new MediaRecorder(mixedStream, options);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordingChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(recordingChunksRef.current, { type: 'video/mp4' });
        setRecordingBlob(blob);
      };

      recorder.start(1000); // 1s slice
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setIsPaused(false);
      setRecordingDuration(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);

      if (encounterId && socketRef.current) {
        socketRef.current.emit('recording-status', {
          encounterId,
          isRecording: true,
          startedBy: 'Doctor',
          type: 'local'
        });
      }
    } catch (err) {
      console.error("Failed to start MediaRecorder", err);
      alert("Could not start recording.");
    }
  }, [localStream, remoteStream, encounterId]);

  const pauseRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
      setIsPaused(true);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    }
  }, []);

  const resumeRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
      mediaRecorderRef.current.resume();
      setIsPaused(false);
      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsPaused(false);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);

      if (encounterId && socketRef.current) {
        socketRef.current.emit('recording-status', {
          encounterId,
          isRecording: false,
          startedBy: 'Doctor',
          type: 'local'
        });
      }
    }
  }, [encounterId]);

  const clearRecording = useCallback(() => {
    setRecordingBlob(null);
  }, []);

  // Track browser online/offline for adaptive consultation mode
  useEffect(() => {
    const goOffline = () => {
      setIsConnected(false);
      setConnectionQuality('offline');
    };
    const goOnline = () => {
      setConnectionQuality(prev => (prev === 'offline' ? 'async-chat' : prev));
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  // Adaptive network monitoring with hysteresis & automatic video/audio/async switching
  useEffect(() => {
    if (!navigator.onLine) {
      setConnectionQuality('offline');
      return;
    }
    if (!isConnected || !peerConnectionRef.current) return;
    const interval = setInterval(async () => {
      if (!navigator.onLine) {
        setConnectionQuality('offline');
        return;
      }
      if (!peerConnectionRef.current || isRestartingIce.current) return;
      try {
        const stats = await peerConnectionRef.current.getStats();
        let hasPoorStat = false;
        let hasSevereStat = false;

        stats.forEach(report => {
          if (report.type === 'inbound-rtp' && report.kind === 'video') {
            const packetLoss = report.packetsLost / (report.packetsReceived + report.packetsLost || 1);
            if (packetLoss > 0.15 || report.jitter > 0.08) hasSevereStat = true;
            else if (packetLoss > 0.05 || report.jitter > 0.04) hasPoorStat = true;
          }
          if (report.type === 'candidate-pair' && report.state === 'succeeded') {
            if (report.currentRoundTripTime > 0.8) hasSevereStat = true;
            else if (report.currentRoundTripTime > 0.35) hasPoorStat = true;
          }
        });

        if (hasSevereStat) {
          qualityScore.current = Math.max(0, qualityScore.current - 2);
        } else if (hasPoorStat) {
          qualityScore.current = Math.max(0, qualityScore.current - 1);
        } else {
          qualityScore.current = Math.min(5, qualityScore.current + 1);
        }

        if (qualityScore.current === 0) {
          setConnectionQuality('async-chat');
          if (localStreamRef.current) {
            localStreamRef.current.getVideoTracks().forEach(t => { t.enabled = false; });
            autoPausedVideoRef.current = true;
          }
        } else if (qualityScore.current === 1) {
          setConnectionQuality('audio-only');
          if (localStreamRef.current) {
            localStreamRef.current.getVideoTracks().forEach(t => { t.enabled = false; });
            autoPausedVideoRef.current = true;
          }
        } else if (qualityScore.current <= 3) {
          setConnectionQuality('poor');
          const videoSender = peerConnectionRef.current.getSenders().find(s => s.track?.kind === 'video');
          if (videoSender) {
            const params = videoSender.getParameters();
            if (params.encodings?.length) {
              params.encodings[0].maxBitrate = 250000;
              params.encodings[0].scaleResolutionDownBy = 2;
              videoSender.setParameters(params).catch(() => {});
            }
          }
        } else if (qualityScore.current === 5) {
          setConnectionQuality('good');
          const videoSender = peerConnectionRef.current.getSenders().find(s => s.track?.kind === 'video');
          if (videoSender) {
            const params = videoSender.getParameters();
            if (params.encodings?.length) {
              params.encodings[0].maxBitrate = 1500000;
              params.encodings[0].scaleResolutionDownBy = 1;
              videoSender.setParameters(params).catch(() => {});
            }
          }
          if (autoPausedVideoRef.current && !isVideoOff && localStreamRef.current) {
            localStreamRef.current.getVideoTracks().forEach(t => { t.enabled = true; });
            autoPausedVideoRef.current = false;
          }
        }
      } catch (err) {
        console.error('Failed to get stats', err);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [isConnected, isVideoOff]);

  // Emit doctor network mode change to patient
  useEffect(() => {
    if (isConnected && socketRef.current && encounterId) {
      socketRef.current.emit('network-mode-change', {
        encounterId,
        mode: connectionQuality,
        role: 'doctor'
      });
    }
  }, [connectionQuality, isConnected, encounterId]);

  return {
    // Streams & Connection
    localStream,
    remoteStream,
    isConnected,
    error,
    connectionQuality,
    remoteConnectionQuality,
    startCall,
    endMeetingReason,

    // Audio / Video
    isAudioMuted,
    isVideoOff,
    toggleAudio,
    toggleVideo,
    remoteAudioMuted,
    remoteVideoOff,
    audioLevel,

    // Screen Share
    isScreenSharing,
    remoteScreenSharing,
    startScreenShare,
    stopScreenShare,

    // Recording
    isRecording,
    isPaused,
    recordingDuration,
    recordingBlob,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    clearRecording,

    // Interactive
    isHandRaised,
    remoteHandRaised,
    toggleRaiseHand,
    reactions,
    sendReaction,
    whiteboardStrokes,
    sendWhiteboardStroke,
    clearWhiteboard,

    // Devices
    audioInputDevices,
    videoInputDevices,
    audioOutputDevices,
    selectedCameraId,
    selectedMicId,
    selectedSpeakerId,
    switchCamera,
    switchMicrophone,
    switchAudioOutput,
    refreshDevices,

    // Host Controls
    muteRemoteParticipant,
    endMeetingForAll,
    
    // Debug exports
    pc: peerConnectionRef.current,
    socket: socketRef.current
  };
};
