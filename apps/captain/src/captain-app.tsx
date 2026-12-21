import { OrderApp } from "@outlett/order-ui";
import { SettingsScreen } from "./features/appearance/settings-screen";
import { useCaptainTheme } from "./features/appearance/use-captain-theme";
import "./features/appearance/theme.css";

export function CaptainApp() {
  const { dark, changeTheme } = useCaptainTheme();
  return <OrderApp mode="captain" settings={<SettingsScreen dark={dark} onThemeChange={changeTheme} />} />;
}
