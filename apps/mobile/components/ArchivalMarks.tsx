import React from "react";
import Svg, { Circle, Path } from "react-native-svg";

interface SealProps {
  size?: number;
  fill?: string;
  stroke?: string;
  innerColor?: string;
}

/**
 * Tactile scalloped wax seal emblem for sealed letters and pulse confirmations.
 */
export function WaxSealMark({
  size = 36,
  fill = "#946628",
  stroke = "#76501D",
  innerColor = "#FFFDF8",
}: SealProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      {/* Subtle irregular scalloped wax perimeter */}
      <Path
        d="M20 2.5C22.4 2.5 24.3 3.9 26.5 4.4C28.8 4.9 31.3 4.8 32.9 6.5C34.6 8.2 34.6 10.7 35.4 12.9C36.2 15.1 37.6 17.1 37.5 19.6C37.4 22.1 35.9 24.1 35.2 26.3C34.5 28.6 34.4 31.1 32.7 32.7C31 34.4 28.5 34.3 26.3 35.1C24.1 35.9 22.1 37.5 19.6 37.5C17.1 37.5 15.1 35.9 12.9 35.1C10.7 34.3 8.2 34.4 6.5 32.7C4.8 31 4.9 28.5 4.1 26.3C3.3 24.1 2.4 22 2.5 19.6C2.6 17.2 3.9 15.2 4.6 12.9C5.3 10.6 5.3 8.1 7 6.5C8.7 4.9 11.2 4.9 13.5 4.3C15.8 3.7 17.6 2.5 20 2.5Z"
        fill={fill}
        stroke={stroke}
        strokeWidth={1.2}
      />
      {/* Embossed inner seal ring */}
      <Circle
        cx="20"
        cy="20"
        r="11.5"
        stroke={innerColor}
        strokeOpacity={0.55}
        strokeWidth={1.1}
      />
      {/* Botanical sprig inside seal */}
      <Path
        d="M20 26.5V14M20 21.5C17.4 21.2 15.6 19.4 15.6 16.8C18.1 17 19.8 18.8 20 21.5ZM20 18.8C22.4 18.5 24.2 16.7 24.2 14.2C21.8 14.5 20.1 16.3 20 18.8Z"
        stroke={innerColor}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Architectural envelope V-fold hairline along top edge of a sealed card.
 */
export function EnvelopeFlapSeam({
  stroke = "#DDD4C2",
  tint = "#F3EDE0",
}: {
  stroke?: string;
  tint?: string;
}) {
  return (
    <Svg
      width="100%"
      height={26}
      viewBox="0 0 360 26"
      preserveAspectRatio="none"
      fill="none"
    >
      <Path d="M0 0H360L180 24L0 0Z" fill={tint} fillOpacity={0.65} />
      <Path d="M0 0.5L180 24.5L360 0.5" stroke={stroke} strokeWidth={1.2} />
    </Svg>
  );
}

/**
 * Quiet botanical emblem used in header identity and sign-in cover.
 */
export function BotanicalCrest({
  size = 26,
  color = "#274E3B",
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      <Circle cx="14" cy="14" r="12.5" stroke={color} strokeOpacity={0.28} strokeWidth={1.2} />
      <Path
        d="M14 21V8.5M14 16.5C10.8 16.1 8.8 13.8 8.8 10.6C11.9 10.9 13.8 13.1 14 16.5ZM14 13.4C17.1 13.1 19 10.9 19 7.8C16 8.1 14.1 10.3 14 13.4Z"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
