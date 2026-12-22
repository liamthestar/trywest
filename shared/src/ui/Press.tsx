import { Button, type ButtonProps } from "./uilib/button/button";

interface Props extends Omit<ButtonProps, "variant" | "size"> {
  look?: "hot" | "plain" | "sun";
  small?: boolean;
  wide?: boolean;
}

/** UI Library's button with West's pressable face. */
export const Press = ({ look = "hot", small, wide, className, ...props }: Props) => (
  <Button {...props} className={["press", look !== "hot" && look, small && "small", wide && "wide", className].filter(Boolean).join(" ")} />
);
