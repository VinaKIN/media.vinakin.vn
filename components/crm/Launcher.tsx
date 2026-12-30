import { PreviewDock } from "../../modules/hub/Dock";
import { PageStudio } from "../../shared/shell/PageStudio";
import { ApplicationPicker, type PickerProps } from "./ApplicationPicker";

export { LauncherButton } from "./ApplicationPicker";

// Các trang đã có thanh chat và trình chỉnh sửa riêng chỉ cần ApplicationPicker.
export function LauncherMenu({
  showDock = true,
  showPinned = true,
  ...props
}: PickerProps & { showDock?: boolean }) {
  const { chat, home, marketing, portable = false, light = false, hr, suite, center } = props;
  const previews = props.previews ?? (portable || !!hr || !!suite || !!center);
  return (
    <>
      {showDock && previews && !chat && !home && !marketing && (
        <PreviewDock portable={portable} light={light} />
      )}
      <ApplicationPicker {...props} showPinned={showPinned} />
      {portable && previews && !marketing && <PageStudio />}
    </>
  );
}
