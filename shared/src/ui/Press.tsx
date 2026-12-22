import { Button, type ButtonProps } from "./uilib/button/button";

interface Props extends Omit<ButtonProps, "variant" | "size"> {
  look?: "ink" | "plain" | "ghost";
  small?: boolean;
  wide?: boolean;
}

const VARIANT = { ink: "primary", plain: "secondary", ghost: "ghost" } as const;

/** UI Library's button in the pill shape its own site uses. */
export const Press = ({ look = "ink", small, wide, className, ...props }: Props) => (
  <Button {...props} variant={VARIANT[look]} size={small ? "md" : "lg"} className={["press", wide && "wide", className].filter(Boolean).join(" ")} />
);
