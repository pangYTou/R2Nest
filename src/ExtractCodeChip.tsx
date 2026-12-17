import { useState } from "react";
import { Chip, Tooltip } from "@mui/material";

import { translate } from "./app/strings";

/** 提取码默认用同长度的 * 隐藏，点击可显示/再次点击隐藏。 */
function ExtractCodeChip({ code }: { code: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <Tooltip
      title={visible ? translate("hideExtractCode") : translate("showExtractCode")}
      enterDelay={400}
    >
      <Chip
        size="small"
        variant="outlined"
        onClick={() => setVisible((value) => !value)}
        label={translate("extractCodeLabel", {
          code: visible ? code : "*".repeat(code.length),
        })}
        sx={{ cursor: "pointer" }}
      />
    </Tooltip>
  );
}

export default ExtractCodeChip;
