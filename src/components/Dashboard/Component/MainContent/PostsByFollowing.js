import React from "react";
import { Box } from "@mui/material";
import DynamicFeedRoundedIcon from "@mui/icons-material/DynamicFeedRounded";
import Feed from "./Feed";
import { PageHero } from "../../../common/DashKit";
import { useAuth } from "../../../../contexts/AuthContext";

/** /dashboard/followingPost — the feed, opened on the "Following" tab. */
const PostsByFollowing = () => {
  const { userProfile } = useAuth();
  return (
    <Box sx={{ maxWidth: 760, mx: "auto" }}>
      <PageHero
        tone="green"
        icon={DynamicFeedRoundedIcon}
        eyebrow="Following feed"
        title="Updates from the alumni you follow"
        stats={[
          { label: "Following", value: (userProfile?.following || []).length },
          { label: "Followers", value: (userProfile?.followers || []).length },
        ]}
      />
      <Feed initialTab="following" showComposer={false} />
    </Box>
  );
};

export default PostsByFollowing;
