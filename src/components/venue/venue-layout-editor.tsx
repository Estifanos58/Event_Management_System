"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { VenueLayoutViewport } from "@/components/venue/venue-layout-viewport";
import {
  VENUE_ZONE_KINDS,
  createPresetVenueLayout,
  type VenueLayout,
  type VenuePresetKey,
  type VenueZone,
} from "@/domains/events/venue-layout";

type VenueLayoutEditorProps = {
  eventId: string;
  initialLayout: VenueLayout | null;
  ticketClasses: Array<{ id: string; name: string; type: string; capacity: number }>;
  gates: Array<{ id: string; name: string; code: string | null }>;
  canManage: boolean;
};

const PRESET_OPTIONS: Array<{ key: VenuePresetKey; label: string }> = [
  { key: "CONCERT_ARENA", label: "Concert Arena" },
  { key: "CONFERENCE_HALL", label: "Conference Hall" },
  { key: "EXPO_FLOOR", label: "Expo Pavilion" },
  { key: "AMPHITHEATER", label: "Amphitheater" },
];

export function VenueLayoutEditor({
  eventId,
  initialLayout,
  ticketClasses,
  gates,
  canManage,
}: VenueLayoutEditorProps) {
  const [layout, setLayout] = useState<VenueLayout>(
    () =>
      initialLayout ??
      createPresetVenueLayout("CONCERT_ARENA", {
        ticketClasses,
        gates,
      }),
  );
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(
    () => layout.zones[1]?.id ?? layout.zones[0]?.id ?? null,
  );
  const [saving, setSaving] = useState(false);

  const selectedZone =
    layout.zones.find((zone) => zone.id === selectedZoneId) ?? layout.zones[0] ?? null;

  const applyPreset = (preset: VenuePresetKey) => {
    const next = createPresetVenueLayout(preset, { ticketClasses, gates });
    setLayout(next);
    setSelectedZoneId(next.zones[1]?.id ?? next.zones[0]?.id ?? null);
    toast.info(`Loaded ${preset.toLowerCase().replace("_", " ")} floorplan template.`);
  };

  const updateZone = (zoneId: string, patch: Partial<VenueZone>) => {
    setLayout((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => (z.id === zoneId ? { ...z, ...patch } : z)),
    }));
  };

  const addZone = () => {
    const newZone: VenueZone = {
      id: `zone-${Date.now().toString(36)}`,
      label: `Section ${layout.zones.length + 1}`,
      kind: "SEATING",
      x: 16,
      z: 30,
      width: 24,
      depth: 16,
      elevation: 1.6,
      capacity: 120,
      ticketClassId: ticketClasses[0]?.id ?? null,
      color: "#2563EB",
    };
    setLayout((prev) => ({
      ...prev,
      zones: [...prev.zones, newZone],
    }));
    setSelectedZoneId(newZone.id);
  };

  const removeZone = (zoneId: string) => {
    if (layout.zones.length <= 1) {
      toast.error("At least one venue zone is required.");
      return;
    }
    setLayout((prev) => {
      const filtered = prev.zones.filter((z) => z.id !== zoneId);
      setSelectedZoneId(filtered[0]?.id ?? null);
      return { ...prev, zones: filtered };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const response = await fetch(`/api/events/${eventId}/venue-layout`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(layout),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not save venue layout.");
      }
      toast.success("2D/3D venue layout saved and published to event details.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 rounded-2xl border border-[#E4E4DE] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4DE] pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-[#E24A22]">
            Interactive Spatial Map
          </p>
          <h2 className="mt-1 font-display text-xl font-bold text-[#0B0D11]">
            2D &amp; 3D Venue Floorplan Builder
          </h2>
          <p className="mt-1 text-sm text-[#575B66]">
            Map seating tiers, VIP zones, and check-in gates visually for attendees and operations staff.
          </p>
        </div>

        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_OPTIONS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyPreset(preset.key)}
                className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  layout.preset === preset.key
                    ? "border-[#0B0D11] bg-[#0B0D11] text-white"
                    : "border-[#E4E4DE] bg-[#F8F8F6] text-[#0B0D11] hover:border-[#0B0D11]"
                }`}
              >
                {preset.label}
              </button>
            ))}
            <Button
              size="sm"
              onClick={handleSave}
              disabled={saving}
              className="gap-1.5 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? "Saving..." : "Save Layout"}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <VenueLayoutViewport
          layout={layout}
          ticketClasses={ticketClasses}
          initialMode="3D"
          selectedZoneId={selectedZone?.id ?? null}
          onSelectZone={(z) => setSelectedZoneId(z?.id ?? null)}
          heightClassName="h-[430px]"
        />

        {canManage && selectedZone ? (
          <div className="space-y-4 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#0B0D11]">
                Inspector: {selectedZone.label}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={addZone}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[#E4E4DE] bg-white px-2 text-xs font-medium text-[#0B0D11] hover:border-[#0B0D11]"
                >
                  <Plus className="h-3 w-3" />
                  Add Zone
                </button>
                <button
                  type="button"
                  onClick={() => removeZone(selectedZone.id)}
                  aria-label="Remove selected zone"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E4E4DE] bg-white text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-[#0B0D11] sm:col-span-2">
                Section Label
                <Input
                  className="mt-1 bg-white"
                  value={selectedZone.label}
                  onChange={(e) => updateZone(selectedZone.id, { label: e.target.value })}
                />
              </label>

              <label className="text-xs font-medium text-[#0B0D11]">
                Zone Type
                <select
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 text-sm text-[#0B0D11]"
                  value={selectedZone.kind}
                  onChange={(e) =>
                    updateZone(selectedZone.id, {
                      kind: e.target.value as VenueZone["kind"],
                    })
                  }
                >
                  {VENUE_ZONE_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {kind}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-medium text-[#0B0D11]">
                Linked Ticket Tier
                <select
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4E4DE] bg-white px-2.5 text-sm text-[#0B0D11]"
                  value={selectedZone.ticketClassId ?? ""}
                  onChange={(e) =>
                    updateZone(selectedZone.id, {
                      ticketClassId: e.target.value || null,
                    })
                  }
                >
                  <option value="">None (Structural / General)</option>
                  {ticketClasses.map((tc) => (
                    <option key={tc.id} value={tc.id}>
                      {tc.name} ({tc.type})
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-medium text-[#0B0D11]">
                X Position ({layout.unit})
                <Input
                  className="mt-1 bg-white font-mono"
                  type="number"
                  min={0}
                  max={layout.width - 4}
                  value={selectedZone.x}
                  onChange={(e) =>
                    updateZone(selectedZone.id, { x: Number(e.target.value) || 0 })
                  }
                />
              </label>

              <label className="text-xs font-medium text-[#0B0D11]">
                Z Position ({layout.unit})
                <Input
                  className="mt-1 bg-white font-mono"
                  type="number"
                  min={0}
                  max={layout.depth - 4}
                  value={selectedZone.z}
                  onChange={(e) =>
                    updateZone(selectedZone.id, { z: Number(e.target.value) || 0 })
                  }
                />
              </label>

              <label className="text-xs font-medium text-[#0B0D11]">
                Width ({layout.unit})
                <Input
                  className="mt-1 bg-white font-mono"
                  type="number"
                  min={4}
                  max={layout.width}
                  value={selectedZone.width}
                  onChange={(e) =>
                    updateZone(selectedZone.id, { width: Number(e.target.value) || 4 })
                  }
                />
              </label>

              <label className="text-xs font-medium text-[#0B0D11]">
                Depth ({layout.unit})
                <Input
                  className="mt-1 bg-white font-mono"
                  type="number"
                  min={4}
                  max={layout.depth}
                  value={selectedZone.depth}
                  onChange={(e) =>
                    updateZone(selectedZone.id, { depth: Number(e.target.value) || 4 })
                  }
                />
              </label>

              <label className="text-xs font-medium text-[#0B0D11]">
                Capacity
                <Input
                  className="mt-1 bg-white font-mono"
                  type="number"
                  min={0}
                  value={selectedZone.capacity ?? 0}
                  onChange={(e) =>
                    updateZone(selectedZone.id, { capacity: Number(e.target.value) || 0 })
                  }
                />
              </label>

              <label className="text-xs font-medium text-[#0B0D11]">
                Accent Color
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={selectedZone.color}
                    onChange={(e) => updateZone(selectedZone.id, { color: e.target.value })}
                    className="h-9 w-12 cursor-pointer rounded border border-[#E4E4DE] bg-white p-0.5"
                  />
                  <Input
                    className="bg-white font-mono text-xs"
                    value={selectedZone.color}
                    onChange={(e) => updateZone(selectedZone.id, { color: e.target.value })}
                  />
                </div>
              </label>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
