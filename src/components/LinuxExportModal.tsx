import { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { buildLinuxNativeBundle, downloadTextFile } from '../lib/linuxPackage';

interface LinuxExportModalProps {
  open: boolean;
  onClose: () => void;
}

export function LinuxExportModal({ open, onClose }: LinuxExportModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const bundle = buildLinuxNativeBundle(window.location.origin);
  const setupCmd = `mkdir -p ~/spinpix-linux && mv ~/Downloads/{widget.html,main.js,preload.js,package.json,run.sh,spinpix-watcher.sh,install-autostart.sh,spinpix.desktop} ~/spinpix-linux/ && chmod +x ~/spinpix-linux/*.sh && ~/spinpix-linux/run.sh`;

  const handleDownloadAll = () => {
    downloadTextFile('widget.html', bundle.widgetHtml, 'text/html');
    window.setTimeout(() => downloadTextFile('main.js', bundle.electronMain, 'text/javascript'), 120);
    window.setTimeout(() => downloadTextFile('preload.js', bundle.electronPreload, 'text/javascript'), 240);
    window.setTimeout(() => downloadTextFile('package.json', bundle.electronPackageJson, 'application/json'), 360);
    window.setTimeout(() => downloadTextFile('run.sh', bundle.launchScript, 'text/x-shellscript'), 480);
    window.setTimeout(() => downloadTextFile('spinpix-watcher.sh', bundle.watcherScript, 'text/x-shellscript'), 600);
    window.setTimeout(() => downloadTextFile('install-autostart.sh', bundle.installAutostartScript, 'text/x-shellscript'), 720);
    window.setTimeout(() => downloadTextFile('spinpix.desktop', bundle.desktopEntry, 'text/plain'), 840);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(setupCmd);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 widget-no-drag"
      role="dialog"
      aria-modal="true"
      aria-labelledby="linux-modal-title"
    >
      <div className="w-full max-w-lg bg-[#14171c] border border-[#2f3540] text-[#eae5d9] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.75)] space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 id="linux-modal-title" className="font-pixel text-sm text-[#f2ead8]">
              Linux Native Desktop Widget
            </h2>
            <p className="text-xs text-[#9aa0ac] leading-relaxed">
              Run SpinPix as a frameless, transparent, always-on-top rotating disk with global OS media keys on X11 or Wayland.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-[#9aa0ac] hover:text-[#f2ead8] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 text-xs text-[#b8bec9] border-y border-[#242932] py-4">
          <div className="flex items-center justify-between">
            <span>Window Mode</span>
            <span className="text-[#eae5d9]">Frameless · Transparent · Always on Top</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Spotify Sync</span>
            <span className="text-[#eae5d9]">Saved login + Linux MPRIS (playerctl)</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Global Media Keys</span>
            <span className="text-[#eae5d9]">Play/Pause · Next · Previous</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Fallback Hotkeys</span>
            <span className="text-[#eae5d9]">Ctrl+Alt+Space / Left / Right</span>
          </div>
          <div className="flex items-center justify-between">
            <span>System Tray</span>
            <span className="text-[#eae5d9]">Show/Hide · Corner Snap · Controls</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9aa0ac]">
            <span>Run after downloading</span>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="p-3 bg-[#0e1014] border border-[#242932] text-[11px] text-[#d6d1c6] overflow-x-auto whitespace-pre-wrap break-all">
            {setupCmd}
          </pre>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs text-[#b8bec9] hover:text-[#eae5d9] cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleDownloadAll}
            className="flex items-center gap-2 px-4 py-2 text-xs font-medium bg-amber-500 hover:bg-amber-400 text-[#121316] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Linux Files</span>
          </button>
        </div>
      </div>
    </div>
  );
}
