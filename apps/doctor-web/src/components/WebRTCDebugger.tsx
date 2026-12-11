import React, { useEffect, useState } from 'react';
import { Activity, ChevronDown, ChevronUp } from 'lucide-react';

interface DebugProps {
  pc: RTCPeerConnection | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  socket: any;
}

export const WebRTCDebugger: React.FC<DebugProps> = ({ pc, localStream, remoteStream, socket }) => {
  const [open, setOpen] = useState(false);
  const [stats, setStats] = useState<any>({});

  useEffect(() => {
    if (!open) return;
    const interval = setInterval(async () => {
      const newStats: any = {
        camera: localStream
          ? `Yes (${localStream.getVideoTracks().length}V, ${localStream.getAudioTracks().length}A)`
          : 'No',
        localVideoTrackReadyState: localStream?.getVideoTracks()[0]?.readyState || 'N/A',
        localVideoTrackEnabled:
          localStream?.getVideoTracks()[0]?.enabled !== false ? 'Yes' : 'No',
        socketConnected: socket?.connected ? 'Yes' : 'No',
        iceState: pc?.iceConnectionState || 'N/A',
        connState: pc?.connectionState || 'N/A',
        signalingState: pc?.signalingState || 'N/A',
        remoteStream: remoteStream
          ? `Yes (${remoteStream.getVideoTracks().length}V, ${remoteStream.getAudioTracks().length}A)`
          : 'No',
        senders: pc?.getSenders().length || 0,
        receivers: pc?.getReceivers().length || 0,
      };

      if (pc) {
        try {
          const rtcStats = await pc.getStats();
          let framesSent = 0;
          let framesReceived = 0;
          let bytesSent = 0;
          let bytesReceived = 0;

          rtcStats.forEach((report) => {
            if (report.type === 'outbound-rtp' && report.kind === 'video') {
              framesSent = report.framesEncoded || 0;
              bytesSent = report.bytesSent || 0;
            }
            if (report.type === 'inbound-rtp' && report.kind === 'video') {
              framesReceived = report.framesDecoded || 0;
              bytesReceived = report.bytesReceived || 0;
            }
          });

          newStats.framesSent = framesSent;
          newStats.framesReceived = framesReceived;
          newStats.bytesSent = bytesSent;
          newStats.bytesReceived = bytesReceived;
        } catch {}
      }
      setStats(newStats);
    }, 1000);
    return () => clearInterval(interval);
  }, [open, pc, localStream, remoteStream, socket]);

  return (
    <div className="fixed bottom-24 left-4 z-30">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="min-h-[36px] px-3 py-1.5 rounded-[8px] bg-[#0B1622]/85 backdrop-blur-md border border-white/15 text-[#BCCCDC] hover:text-white text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
      >
        <Activity size={13} className="text-[#0F8F83]" />
        <span>Diagnostics</span>
        {open ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
      </button>

      {open && (
        <div className="mt-2 w-72 bg-[#0B1622]/95 backdrop-blur-xl text-[#E2E8F0] p-3.5 rounded-[10px] border border-white/15 shadow-2xl font-mono text-[11px]">
          <div className="font-sans font-semibold text-[12px] text-white mb-2">
            WebRTC Diagnostics
          </div>
          <table className="w-full text-left border-collapse">
            <tbody className="divide-y divide-white/10">
              <tr><th className="py-1 font-normal text-[#94A3B8]">Camera</th><td className="py-1 text-right">{stats.camera || '—'}</td></tr>
              <tr><th className="py-1 font-normal text-[#94A3B8]">Socket.io</th><td className="py-1 text-right">{stats.socketConnected || '—'}</td></tr>
              <tr><th className="py-1 font-normal text-[#94A3B8]">Connection</th><td className="py-1 text-right">{stats.connState || '—'}</td></tr>
              <tr><th className="py-1 font-normal text-[#94A3B8]">ICE State</th><td className="py-1 text-right">{stats.iceState || '—'}</td></tr>
              <tr><th className="py-1 font-normal text-[#94A3B8]">Senders / Rcvrs</th><td className="py-1 text-right">{stats.senders ?? 0} / {stats.receivers ?? 0}</td></tr>
              <tr><th className="py-1 font-normal text-[#94A3B8]">Remote Stream</th><td className="py-1 text-right">{stats.remoteStream || '—'}</td></tr>
              <tr><th className="py-1 font-normal text-[#94A3B8]">Frames Sent / Rcvd</th><td className="py-1 text-right">{stats.framesSent ?? 0} / {stats.framesReceived ?? 0}</td></tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
