"use client";

import React, { useState } from "react";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { apiClient } from "../../lib/api-client";
import { Navigation } from "lucide-react";

interface ShareLocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  channelId?: string;
  conversationId?: string;
  onLocationShared?: (locationMsg: any) => void;
}

export const ShareLocationModal: React.FC<ShareLocationModalProps> = ({
  isOpen,
  onClose,
  channelId,
  conversationId,
  onLocationShared,
}) => {
  const [label, setLabel] = useState("Office HQ");
  const [latitude, setLatitude] = useState<number>(37.7749);
  const [longitude, setLongitude] = useState<number>(-122.4194);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGetCurrentLocation = () => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLatitude(pos.coords.latitude);
          setLongitude(pos.coords.longitude);
        },
        (err) => {
          setError(
            "Could not retrieve device location: " + err.message + ". Using preset coordinates.",
          );
        },
      );
    } else {
      setError("Geolocation is not supported by your browser.");
    }
  };

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelId && !conversationId) return;

    setLoading(true);
    setError(null);
    try {
      const msg = await apiClient.shareLocation({
        channelId,
        conversationId,
        latitude,
        longitude,
        label: label.trim() || undefined,
      });
      if (onLocationShared) {
        onLocationShared(msg);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to share location");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Share Location"
      description="Share real-time coordinates with your teammates in this channel."
    >
      <form onSubmit={handleShare} className="space-y-4">
        {error && (
          <div className="p-3 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs rounded-lg border border-amber-200">
            {error}
          </div>
        )}

        <Input
          label="Location Label"
          placeholder="e.g. San Francisco HQ, Coffee Shop"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Latitude"
            type="number"
            step="any"
            value={latitude}
            onChange={(e) => setLatitude(parseFloat(e.target.value))}
            required
          />
          <Input
            label="Longitude"
            type="number"
            step="any"
            value={longitude}
            onChange={(e) => setLongitude(parseFloat(e.target.value))}
            required
          />
        </div>

        <button
          type="button"
          onClick={handleGetCurrentLocation}
          className="flex items-center gap-1.5 text-xs text-[#4A154B] dark:text-indigo-400 font-semibold hover:underline"
        >
          <Navigation className="w-3.5 h-3.5" /> Use my current browser coordinates
        </button>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button type="submit" loading={loading}>
            Share Location
          </Button>
        </div>
      </form>
    </Modal>
  );
};
