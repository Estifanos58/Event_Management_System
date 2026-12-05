"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Box, Layers, MapPin, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import type { VenueGateMarker, VenueLayout, VenueZone } from "@/domains/events/venue-layout";

export type VenueTicketLink = {
  id: string;
  name: string;
  type: string;
  priceLabel?: string;
  capacity?: number;
};

type VenueLayoutViewportProps = {
  layout: VenueLayout;
  ticketClasses?: VenueTicketLink[];
  initialMode?: "2D" | "3D";
  selectedZoneId?: string | null;
  onSelectZone?: (zone: VenueZone | null) => void;
  heightClassName?: string;
};

function ThreeVenueScene({
  layout,
  selectedZoneId,
  onSelectZone,
}: {
  layout: VenueLayout;
  selectedZoneId: string | null;
  onSelectZone: (zone: VenueZone | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const renderFnRef = useRef<(() => void) | null>(null);
  const onSelectRef = useRef(onSelectZone);

  useEffect(() => {
    onSelectRef.current = onSelectZone;
  }, [onSelectZone]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch {
      queueMicrotask(() => {
        setWebglError("3D hardware context unavailable; switch to 2D Floorplan view.");
      });
      return;
    }

    queueMicrotask(() => {
      setWebglError(null);
    });
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#F4F3EF");

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 600);
    const maxSpan = Math.max(layout.width, layout.depth);
    camera.position.set(0, maxSpan * 0.72, maxSpan * 0.88);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 24;
    controls.maxDistance = maxSpan * 2.1;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.target.set(0, 1.5, 0);
    controls.update();
    controlsRef.current = controls;

    const hemiLight = new THREE.HemisphereLight("#FFFFFF", "#D8D6CE", 1.15);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight("#FFF8F0", 1.85);
    dirLight.position.set(maxSpan * 0.65, maxSpan * 0.95, maxSpan * 0.55);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 5;
    dirLight.shadow.camera.far = maxSpan * 3.5;
    const d = maxSpan * 0.75;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);

    const disposables: Array<{ dispose: () => void }> = [];

    // Floor slab + perimeter architectural plinth
    const floorGeo = new THREE.BoxGeometry(layout.width + 6, 0.8, layout.depth + 6);
    const floorMat = new THREE.MeshStandardMaterial({
      color: "#E8E6DF",
      roughness: 0.88,
      metalness: 0.04,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(0, -0.45, 0);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);
    disposables.push(floorGeo, floorMat);

    const grid = new THREE.GridHelper(
      Math.max(layout.width, layout.depth),
      20,
      "#C8C6BE",
      "#DDDCD5",
    );
    grid.position.y = 0.02;
    scene.add(grid);

    const offsetX = layout.width / 2;
    const offsetZ = layout.depth / 2;
    const interactiveMeshes: THREE.Mesh[] = [];

    for (const zone of layout.zones) {
      const cx = zone.x + zone.width / 2 - offsetX;
      const cz = zone.z + zone.depth / 2 - offsetZ;
      const isSelected = zone.id === selectedZoneId;
      const baseColor = new THREE.Color(zone.color);

      const group = new THREE.Group();
      group.position.set(cx, 0, cz);

      const deckGeo = new THREE.BoxGeometry(zone.width, zone.elevation, zone.depth);
      const deckMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: zone.kind === "STAGE" ? 0.55 : 0.42,
        metalness: zone.kind === "STAGE" ? 0.25 : 0.1,
        emissive: isSelected ? baseColor : new THREE.Color("#000000"),
        emissiveIntensity: isSelected ? 0.24 : 0,
      });
      const deckMesh = new THREE.Mesh(deckGeo, deckMat);
      deckMesh.position.y = zone.elevation / 2;
      deckMesh.castShadow = true;
      deckMesh.receiveShadow = true;
      deckMesh.userData = { zone };
      group.add(deckMesh);
      interactiveMeshes.push(deckMesh);
      disposables.push(deckGeo, deckMat);

      if (zone.kind === "STAGE") {
        const trussMat = new THREE.MeshStandardMaterial({
          color: "#1B1F27",
          metalness: 0.65,
          roughness: 0.3,
        });
        const pillarGeo = new THREE.BoxGeometry(0.9, 6.2, 0.9);
        const corners = [
          [-zone.width / 2 + 1, -zone.depth / 2 + 1],
          [zone.width / 2 - 1, -zone.depth / 2 + 1],
          [-zone.width / 2 + 1, zone.depth / 2 - 1],
          [zone.width / 2 - 1, zone.depth / 2 - 1],
        ];
        for (const [px, pz] of corners) {
          const pillar = new THREE.Mesh(pillarGeo, trussMat);
          pillar.position.set(px, zone.elevation + 3.1, pz);
          pillar.castShadow = true;
          group.add(pillar);
        }
        const beamGeo = new THREE.BoxGeometry(zone.width - 1, 0.7, 0.8);
        const frontBeam = new THREE.Mesh(beamGeo, trussMat);
        frontBeam.position.set(0, zone.elevation + 6.1, zone.depth / 2 - 1);
        group.add(frontBeam);

        const screenGeo = new THREE.BoxGeometry(zone.width * 0.72, 3.6, 0.35);
        const screenMat = new THREE.MeshStandardMaterial({
          color: "#E24A22",
          emissive: "#E24A22",
          emissiveIntensity: 0.45,
          roughness: 0.25,
        });
        const screen = new THREE.Mesh(screenGeo, screenMat);
        screen.position.set(0, zone.elevation + 2.6, -zone.depth / 2 + 1.4);
        group.add(screen);
        disposables.push(trussMat, pillarGeo, beamGeo, screenGeo, screenMat);
      } else if (zone.kind === "VIP" || zone.kind === "SEATING") {
        const rowCount = Math.min(zone.rows ?? 4, 8);
        const tierStepH = 0.28;
        const stepDepth = (zone.depth * 0.84) / rowCount;
        const benchMat = new THREE.MeshStandardMaterial({
          color: baseColor.clone().lerp(new THREE.Color("#FFFFFF"), 0.28),
          roughness: 0.5,
          metalness: 0.08,
        });
        for (let r = 0; r < rowCount; r += 1) {
          const benchGeo = new THREE.BoxGeometry(
            zone.width * 0.88,
            0.35,
            Math.max(0.6, stepDepth * 0.62),
          );
          const bench = new THREE.Mesh(benchGeo, benchMat);
          bench.position.set(
            0,
            zone.elevation + 0.18 + r * tierStepH * 0.4,
            -zone.depth / 2 + stepDepth * (r + 0.8),
          );
          bench.castShadow = true;
          group.add(bench);
          disposables.push(benchGeo);
        }
        disposables.push(benchMat);
      } else if (zone.kind === "BOOTH") {
        const roofGeo = new THREE.BoxGeometry(zone.width * 0.94, 0.35, zone.depth * 0.94);
        const roofMat = new THREE.MeshStandardMaterial({
          color: "#0B0D11",
          roughness: 0.4,
          metalness: 0.35,
        });
        const roof = new THREE.Mesh(roofGeo, roofMat);
        roof.position.set(0, zone.elevation + 2.2, 0);
        group.add(roof);
        disposables.push(roofGeo, roofMat);
      }

      if (isSelected) {
        const outlineGeo = new THREE.EdgesGeometry(deckGeo);
        const outlineMat = new THREE.LineBasicMaterial({ color: "#0B0D11" });
        const outline = new THREE.LineSegments(outlineGeo, outlineMat);
        outline.position.y = zone.elevation / 2;
        group.add(outline);
        disposables.push(outlineGeo, outlineMat);
      }

      scene.add(group);
    }

    // Entry gate portals
    const portalMat = new THREE.MeshStandardMaterial({
      color: "#0B0D11",
      roughness: 0.35,
      metalness: 0.5,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: "#10B981",
      emissive: "#10B981",
      emissiveIntensity: 0.6,
    });
    const gatePillarGeo = new THREE.BoxGeometry(0.6, 3.6, 0.6);
    const gateHeaderGeo = new THREE.BoxGeometry(3.8, 0.7, 0.8);
    const gateBeaconGeo = new THREE.BoxGeometry(2.6, 0.25, 0.25);
    disposables.push(portalMat, beaconMat, gatePillarGeo, gateHeaderGeo, gateBeaconGeo);

    for (const gate of layout.gates) {
      const gx = gate.x - offsetX;
      const gz = gate.z - offsetZ;
      const gateGroup = new THREE.Group();
      gateGroup.position.set(gx, 0, gz);
      if (gate.side === "EAST" || gate.side === "WEST") {
        gateGroup.rotation.y = Math.PI / 2;
      }

      const leftPillar = new THREE.Mesh(gatePillarGeo, portalMat);
      leftPillar.position.set(-1.5, 1.8, 0);
      const rightPillar = new THREE.Mesh(gatePillarGeo, portalMat);
      rightPillar.position.set(1.5, 1.8, 0);
      const header = new THREE.Mesh(gateHeaderGeo, portalMat);
      header.position.set(0, 3.7, 0);
      const beacon = new THREE.Mesh(gateBeaconGeo, beaconMat);
      beacon.position.set(0, 4.15, 0);

      gateGroup.add(leftPillar, rightPillar, header, beacon);
      scene.add(gateGroup);
    }

    let rafId: number | null = null;
    let disposed = false;

    const renderScene = () => {
      if (disposed) return;
      rafId = null;
      const needsMore = controls.update();
      renderer.render(scene, camera);
      if (needsMore) {
        requestRender();
      }
    };

    const requestRender = () => {
      if (disposed || rafId !== null) return;
      rafId = window.requestAnimationFrame(renderScene);
    };

    renderFnRef.current = requestRender;
    controls.addEventListener("change", requestRender);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length > 0 && hits[0]?.object.userData.zone) {
        onSelectRef.current(hits[0].object.userData.zone as VenueZone);
      }
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);

    const observer = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(container.clientWidth, 280);
      const h = Math.max(container.clientHeight, 280);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      requestRender();
    });
    observer.observe(container);

    requestRender();

    return () => {
      disposed = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      controls.removeEventListener("change", requestRender);
      controls.dispose();
      for (const item of disposables) {
        item.dispose();
      }
      envTarget.dispose();
      renderer.dispose();
    };
  }, [layout, selectedZoneId]);

  const handleResetView = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const maxSpan = Math.max(layout.width, layout.depth);
    cam.position.set(0, maxSpan * 0.72, maxSpan * 0.88);
    ctrl.target.set(0, 1.5, 0);
    ctrl.update();
    renderFnRef.current?.();
  };

  const handleZoom = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const dir = cam.position.clone().sub(ctrl.target);
    const nextDist = THREE.MathUtils.clamp(
      dir.length() * factor,
      24,
      Math.max(layout.width, layout.depth) * 2.1,
    );
    dir.setLength(nextDist);
    cam.position.copy(ctrl.target).add(dir);
    ctrl.update();
    renderFnRef.current?.();
  };

  if (webglError) {
    return (
      <div className="flex h-full min-h-[320px] items-center justify-center rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-6 text-center text-sm text-[#575B66]">
        {webglError}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-[#E4E4DE] bg-[#F4F3EF]">
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      <div className="pointer-events-auto absolute bottom-3 left-3 flex items-center gap-1.5 rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 shadow-sm">
        <button
          type="button"
          onClick={handleResetView}
          className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-[#0B0D11] transition-colors hover:bg-[#F8F8F6]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </button>
        <button
          type="button"
          onClick={() => handleZoom(0.84)}
          aria-label="Zoom in 3D view"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-[#0B0D11] transition-colors hover:bg-[#F8F8F6]"
        >
          <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => handleZoom(1.18)}
          aria-label="Zoom out 3D view"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-[#0B0D11] transition-colors hover:bg-[#F8F8F6]"
        >
          <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <span className="hidden pl-1 text-[11px] text-[#575B66] sm:inline">
          Drag to orbit · Scroll to zoom · Click section
        </span>
      </div>
    </div>
  );
}

export function VenueLayoutViewport({
  layout,
  ticketClasses = [],
  initialMode = "2D",
  selectedZoneId: controlledSelectedId,
  onSelectZone,
  heightClassName = "h-[400px]",
}: VenueLayoutViewportProps) {
  const [mode, setMode] = useState<"2D" | "3D">(initialMode);
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(
    layout.zones[1]?.id ?? layout.zones[0]?.id ?? null,
  );

  const activeZoneId =
    controlledSelectedId !== undefined ? controlledSelectedId : internalSelectedId;

  const selectedZone = useMemo(
    () => layout.zones.find((z) => z.id === activeZoneId) ?? null,
    [layout.zones, activeZoneId],
  );

  const ticketById = useMemo(
    () => new Map(ticketClasses.map((tc) => [tc.id, tc])),
    [ticketClasses],
  );

  const handleSelect = (zone: VenueZone | null) => {
    if (controlledSelectedId === undefined) {
      setInternalSelectedId(zone?.id ?? null);
    }
    onSelectZone?.(zone);
  };

  const linkedTicket = selectedZone?.ticketClassId
    ? ticketById.get(selectedZone.ticketClassId)
    : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[#E4E4DE] bg-[#F8F8F6] p-1">
          <button
            type="button"
            onClick={() => setMode("2D")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === "2D"
                ? "bg-white text-[#0B0D11] shadow-xs"
                : "text-[#575B66] hover:text-[#0B0D11]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            2D Floorplan
          </button>
          <button
            type="button"
            onClick={() => setMode("3D")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === "3D"
                ? "bg-white text-[#0B0D11] shadow-xs"
                : "text-[#575B66] hover:text-[#0B0D11]"
            }`}
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            3D Spatial
          </button>
        </div>

        <span className="font-mono text-xs text-[#575B66] tabular-nums">
          {layout.width}
          {layout.unit} × {layout.depth}
          {layout.unit} · {layout.zones.length} sections · {layout.gates.length} gates
        </span>
      </div>

      <div className={heightClassName}>
        {mode === "3D" ? (
          <ThreeVenueScene
            layout={layout}
            selectedZoneId={activeZoneId}
            onSelectZone={handleSelect}
          />
        ) : (
          <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl border border-[#E4E4DE] bg-[#F4F3EF] p-3">
            <svg
              viewBox={`0 0 ${layout.width} ${layout.depth}`}
              className="h-full w-full max-w-full"
              role="img"
              aria-label="Interactive 2D event venue floorplan"
            >
              <defs>
                <pattern id="venue-grid" width="5" height="5" patternUnits="userSpaceOnUse">
                  <path
                    d="M 5 0 L 0 0 0 5"
                    fill="none"
                    stroke="#DEDCD4"
                    strokeWidth="0.2"
                  />
                </pattern>
              </defs>
              <rect
                x={0}
                y={0}
                width={layout.width}
                height={layout.depth}
                rx={1.5}
                fill="url(#venue-grid)"
                stroke="#C9C6BC"
                strokeWidth="0.4"
              />

              {layout.zones.map((zone) => {
                const isSelected = zone.id === activeZoneId;
                return (
                  <g
                    key={zone.id}
                    onClick={() => handleSelect(zone)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={zone.x}
                      y={zone.z}
                      width={zone.width}
                      height={zone.depth}
                      rx={1.2}
                      fill={zone.color}
                      fillOpacity={zone.kind === "STAGE" ? 0.92 : isSelected ? 0.34 : 0.18}
                      stroke={isSelected ? "#0B0D11" : zone.color}
                      strokeWidth={isSelected ? 0.9 : 0.45}
                    />
                    <text
                      x={zone.x + zone.width / 2}
                      y={zone.z + zone.depth / 2 - (zone.capacity ? 1.1 : 0)}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={zone.kind === "STAGE" ? "#FFFFFF" : "#0B0D11"}
                      fontSize="2.7"
                      fontWeight="700"
                    >
                      {zone.label}
                    </text>
                    {zone.capacity ? (
                      <text
                        x={zone.x + zone.width / 2}
                        y={zone.z + zone.depth / 2 + 2.1}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill="#575B66"
                        fontSize="2.1"
                      >
                        Cap {zone.capacity}
                      </text>
                    ) : null}
                  </g>
                );
              })}

              {layout.gates.map((gate: VenueGateMarker) => (
                <g key={gate.id}>
                  <circle
                    cx={gate.x}
                    cy={gate.z}
                    r={1.9}
                    fill="#0B0D11"
                    stroke="#FFFFFF"
                    strokeWidth="0.45"
                  />
                  <text
                    x={gate.x}
                    y={gate.z - 2.7}
                    textAnchor="middle"
                    fill="#0B0D11"
                    fontSize="2.1"
                    fontWeight="600"
                  >
                    {gate.code ?? gate.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        )}
      </div>

      {selectedZone ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] px-4 py-3 text-sm">
          <div className="flex items-center gap-3">
            <span
              className="h-3.5 w-3.5 shrink-0 rounded-sm border border-[#0B0D11]/20"
              style={{ backgroundColor: selectedZone.color }}
              aria-hidden="true"
            />
            <div>
              <p className="font-display font-bold text-[#0B0D11]">
                {selectedZone.label}{" "}
                <span className="font-mono text-xs font-normal text-[#575B66]">
                  · {selectedZone.kind}
                </span>
              </p>
              <p className="text-xs text-[#575B66]">
                {linkedTicket
                  ? `Linked ticket tier: ${linkedTicket.name}${linkedTicket.priceLabel ? ` (${linkedTicket.priceLabel})` : ""}`
                  : selectedZone.capacity
                    ? `Section capacity: ${selectedZone.capacity}`
                    : "Structural / amenity zone"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 font-mono text-xs text-[#575B66] tabular-nums">
            <span>
              {selectedZone.width}
              {layout.unit} × {selectedZone.depth}
              {layout.unit}
            </span>
            {layout.gates.length > 0 ? (
              <span className="inline-flex items-center gap-1 text-[#0B0D11]">
                <MapPin className="h-3.5 w-3.5 text-[#E24A22]" aria-hidden="true" />
                {layout.gates.length} entry gates
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
