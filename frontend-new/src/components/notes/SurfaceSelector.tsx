import React from 'react';
import { Badge } from '@/components/ui/badge';

interface SurfaceSelectorProps {
    toothNumber: number;
    selectedSurfaces: string[];
    onToggleSurface: (surface: string) => void;
    type: 'anterior' | 'premolar' | 'molar';
}

const COLORS = {
    selected: '#2563eb', // blue-600
    unselected: '#f8fafc', // slate-50
    textSelected: '#ffffff',
    textUnselected: '#ef4444', // red-500
    stroke: '#cbd5e1', // slate-300
};

export const SurfaceSelector: React.FC<SurfaceSelectorProps> = ({
    toothNumber,
    selectedSurfaces,
    onToggleSurface,
    type,
}) => {
    const isSelected = (s: string) => selectedSurfaces.includes(s);

    const Surface = ({ x, y, w, h, name, label, fontSize = 24 }: any) => (
        <g onClick={() => onToggleSurface(name)} className="cursor-pointer group">
            <rect
                x={x}
                y={y}
                width={w}
                height={h}
                fill={isSelected(name) ? COLORS.selected : COLORS.unselected}
                stroke={COLORS.stroke}
                strokeWidth="2"
                className="transition-colors duration-200 group-hover:stroke-blue-400"
            />
            <text
                x={x + w / 2}
                y={y + h / 2 + (fontSize / 4)}
                textAnchor="middle"
                fontSize={fontSize}
                fill={isSelected(name) ? COLORS.textSelected : COLORS.textUnselected}
                fontWeight="bold"
                className="pointer-events-none transition-colors duration-200"
                style={{ userSelect: 'none' }}
            >
                {label}
            </text>
        </g>
    );

    const RootLabel = ({ x, y, name, rotate = 0 }: any) => (
        <text
            x={x}
            y={y}
            textAnchor="middle"
            fontSize="14"
            fill={isSelected(name) ? '#10b981' : '#ef4444'}
            fontWeight="bold"
            transform={`rotate(${rotate}, ${x}, ${y})`}
            onClick={() => onToggleSurface(name)}
            className="cursor-pointer select-none"
        >
            Root
        </text>
    );

    const DiagramLayout = () => {
        switch (type) {
            case 'anterior':
                return (
                    <svg viewBox="0 0 320 280" className="w-full h-auto max-w-[320px] mx-auto drop-shadow-sm">
                        <path
                            d="M60,40 L260,40 L300,80 L300,200 L260,240 L60,240 L20,200 L20,80 Z"
                            fill={COLORS.unselected}
                            stroke={COLORS.stroke}
                            strokeWidth="2"
                        />
                        <RootLabel x={160} y={30} name="labial root" />
                        <RootLabel x={20} y={140} name="mesial root" rotate={-90} />
                        <RootLabel x={300} y={140} name="distal root" rotate={90} />
                        <RootLabel x={160} y={258} name="lingual root" />

                        <Surface x={55} y={55} w={210} h={40} name="labial" label="B" />
                        <Surface x={55} y={185} w={210} h={40} name="lingual" label="L" />
                        <Surface x={55} y={95} w={45} h={90} name="mesial" label="M" />
                        <Surface x={220} y={95} w={45} h={90} name="distal" label="D" />

                        <Surface x={100} y={95} w={40} h={90} name="mesial corner" label="C" fontSize={12} />
                        <Surface x={140} y={95} w={40} h={90} name="incisal" label="I" />
                        <Surface x={180} y={95} w={40} h={90} name="distal corner" label="C" fontSize={12} />
                    </svg>
                );

            case 'premolar':
                return (
                    <svg viewBox="0 0 320 320" className="w-full h-auto max-w-[320px] mx-auto drop-shadow-sm">
                        <path
                            d="M160,20 L280,80 L300,160 L280,240 L160,300 L40,240 L20,160 L40,80 Z"
                            fill={COLORS.unselected}
                            stroke={COLORS.stroke}
                            strokeWidth="2"
                        />
                        <RootLabel x={160} y={45} name="buccal root" />
                        <RootLabel x={45} y={165} name="mesial root" rotate={-90} />
                        <RootLabel x={275} y={165} name="distal root" rotate={90} />
                        <RootLabel x={160} y={290} name="lingual root" />

                        <Surface x={70} y={60} w={180} h={35} name="buccal" label="B" />
                        <Surface x={70} y={95} w={180} h={30} name="buccal cusp" label="Cusp" fontSize={14} />
                        <Surface x={70} y={125} w={50} h={70} name="mesial" label="M" />
                        <Surface x={120} y={125} w={80} h={70} name="occlusal" label="O" />
                        <Surface x={200} y={125} w={50} h={70} name="distal" label="D" />
                        <Surface x={70} y={195} w={180} h={30} name="lingual cusp" label="Cusp" fontSize={14} />
                        <Surface x={70} y={225} w={180} h={35} name="lingual" label="L" />
                    </svg>
                );

            case 'molar':
                return (
                    <svg viewBox="0 0 320 320" className="w-full h-auto max-w-[320px] mx-auto drop-shadow-sm">
                        <path
                            d="M160,20 L280,80 L300,160 L280,240 L160,300 L40,240 L20,160 L40,80 Z"
                            fill={COLORS.unselected}
                            stroke={COLORS.stroke}
                            strokeWidth="2"
                        />
                        <RootLabel x={160} y={45} name="buccal root" />
                        <RootLabel x={45} y={165} name="mesial root" rotate={-90} />
                        <RootLabel x={275} y={165} name="distal root" rotate={90} />
                        <RootLabel x={160} y={290} name="lingual root" />

                        <Surface x={70} y={60} w={180} h={30} name="buccal" label="B" fontSize={16} />
                        <Surface x={70} y={90} w={90} h={28} name="mesiobuccal cusp" label="Cusp" fontSize={12} />
                        <Surface x={160} y={90} w={90} h={28} name="distobuccal cusp" label="Cusp" fontSize={12} />

                        <Surface x={70} y={118} w={50} h={84} name="mesial" label="M" />
                        <Surface x={120} y={118} w={80} h={84} name="occlusal" label="O" />
                        <Surface x={200} y={118} w={50} h={84} name="distal" label="D" />

                        <Surface x={70} y={202} w={90} h={28} name="mesiolingual cusp" label="Cusp" fontSize={12} />
                        <Surface x={160} y={202} w={90} h={28} name="distolingual cusp" label="Cusp" fontSize={12} />
                        <Surface x={70} y={230} w={180} h={30} name="lingual" label="L" fontSize={16} />
                    </svg>
                );
        }
    };

    return (
        <div className="bg-white p-4 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                    Tooth {toothNumber} Surfaces
                </h4>
                <Badge variant="secondary" className="capitalize text-[10px] bg-slate-100 text-slate-600 border-none">
                    {type}
                </Badge>
            </div>

            <DiagramLayout />

            <div className="mt-6 flex flex-wrap gap-1.5 min-h-[40px]">
                {selectedSurfaces.map(s => (
                    <Badge
                        key={s}
                        className="capitalize text-[10px] bg-blue-50 text-blue-600 border-blue-100 px-2 py-0.5"
                        onClick={() => onToggleSurface(s)}
                    >
                        {s}
                    </Badge>
                ))}
            </div>
        </div>
    );
};
