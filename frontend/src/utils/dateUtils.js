/**
 * Utility functions for date formatting
 */

/**
 * Formats a timestamp into a user-friendly format
 * @param {string} timestamp - ISO timestamp string
 * @returns {string} Formatted date string
 */
export const formatTimestamp = (timestamp) => {
  if (!timestamp) return "Unknown";

  try {
    const date = new Date(timestamp);

    // Check if date is valid
    if (isNaN(date.getTime())) {
      return "Invalid date";
    }

    const now = new Date();
    const diffInMs = now - date;
    const diffInMinutes = Math.floor(diffInMs / (1000 * 60));
    const diffInHours = Math.floor(diffInMs / (1000 * 60 * 60));
    const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24));

    // Handle future dates
    if (diffInMs < 0) {
      return (
        date.toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        }) +
        " at " +
        date.toLocaleTimeString(undefined, {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
      );
    }

    // If it's within the last minute
    if (diffInMinutes < 1) {
      return "Just now";
    }

    // If it's within the last hour
    if (diffInMinutes < 60) {
      return `${diffInMinutes} minute${diffInMinutes === 1 ? "" : "s"} ago`;
    }

    // If it's within the last 24 hours
    if (diffInHours < 24) {
      return `${diffInHours} hour${diffInHours === 1 ? "" : "s"} ago`;
    }

    // If it's within the last 7 days
    if (diffInDays < 7) {
      return `${diffInDays} day${diffInDays === 1 ? "" : "s"} ago`;
    }

    // If it's within the current year
    if (date.getFullYear() === now.getFullYear()) {
      return (
        date.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }) +
        " at " +
        date.toLocaleTimeString(undefined, {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
      );
    }

    // For older dates, include the year
    return (
      date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      }) +
      " at " +
      date.toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    );
  } catch (error) {
    console.error("Error formatting timestamp:", error);
    return "Invalid date";
  }
};

/**
 * Formats a timestamp into a detailed format for tooltips
 * @param {string} timestamp - ISO timestamp string
 * @returns {string} Detailed formatted date string
 */
export const formatTimestampDetailed = (timestamp) => {
  if (!timestamp) return "Unknown";

  try {
    const date = new Date(timestamp);

    if (isNaN(date.getTime())) {
      return "Invalid date";
    }

    const dateStr = date.toLocaleDateString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    const timeStr = date.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
      timeZoneName: "short",
    });

    return `${dateStr} at ${timeStr}`;
  } catch (error) {
    console.error("Error formatting detailed timestamp:", error);
    return "Invalid date";
  }
};
