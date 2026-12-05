import React from "react";
import { StyleSheet, Text as RNText, TextInput as RNTextInput, type StyleProp, type TextInputProps, type TextProps, type TextStyle } from "react-native";

/**
 * Font Be Vietnam Pro (giống bản Figma). Mỗi độ đậm là 1 file font riêng nên
 * Text / TextInput của app đổi fontWeight → fontFamily tương ứng.
 */
export const FONTS = {
  400: "BeVietnamPro_400Regular",
  500: "BeVietnamPro_500Medium",
  600: "BeVietnamPro_600SemiBold",
  700: "BeVietnamPro_700Bold",
  800: "BeVietnamPro_800ExtraBold",
} as const;

export const fontOf = (weight?: TextStyle["fontWeight"]) => {
  const n = weight === "bold" ? 700 : weight === "normal" || weight == null ? 400 : Number(weight) || 400;
  return FONTS[n >= 800 ? 800 : n >= 700 ? 700 : n >= 600 ? 600 : n >= 500 ? 500 : 400];
};

const withFont = (style: StyleProp<TextStyle>): StyleProp<TextStyle> => {
  const flat = StyleSheet.flatten(style) ?? {};
  return [style, { fontFamily: flat.fontFamily ?? fontOf(flat.fontWeight), fontWeight: undefined }];
};

export function Text(props: TextProps) {
  return <RNText {...props} style={withFont(props.style)} />;
}

export function TextInput(props: TextInputProps) {
  return <RNTextInput {...props} style={withFont(props.style)} />;
}
