import React from "react";
import debounce from "../../../utils/debounce";

// Encapsulates tooltip positioning and scroll preservation logic
// for KeywordSelectionModalComponent.

export function useKeywordTooltipAndScroll() {
  const modalContentRef = React.useRef(null);
  const scrollPositionRef = React.useRef(0);
  const isUpdatingStateRef = React.useRef(false);

  const [tooltip, setTooltip] = React.useState({
    show: false,
    content: "",
    position: { x: 0, y: 0 },
  });

  const preserveScrollPosition = React.useCallback(() => {
    if (modalContentRef.current && scrollPositionRef.current > 0) {
      requestAnimationFrame(() => {
        if (modalContentRef.current) {
          modalContentRef.current.scrollTop = scrollPositionRef.current;
        }
      });
    }
  }, []);

  const saveScrollPosition = React.useCallback(() => {
    if (modalContentRef.current && !isUpdatingStateRef.current) {
      scrollPositionRef.current = modalContentRef.current.scrollTop;
    }
  }, []);

  const handleMouseMove = React.useCallback((option, event) => {
    const content = option.content || option.body || "";
    if (!content.trim()) return;

    let x = event.clientX + 10;
    let y = event.clientY + 10;

    const tooltipWidth = 300;
    const tooltipHeight = 100;

    if (x + tooltipWidth > window.innerWidth - 20) {
      x = event.clientX - tooltipWidth - 10;
    }
    if (x < 10) {
      x = 10;
    }

    if (y + tooltipHeight > window.innerHeight - 20) {
      y = event.clientY - tooltipHeight - 10;
    }
    if (y < 10) {
      y = 10;
    }

    setTooltip({
      show: true,
      content,
      position: { x, y },
    });
  }, []);

  const handleMouseEnter = React.useCallback(
    (option, event) => {
      const content = option.content || option.body || "";
      if (!content.trim()) return;
      handleMouseMove(option, event);
    },
    [handleMouseMove],
  );

  const handleMouseLeave = React.useCallback(() => {
    setTooltip((prev) => ({ ...prev, show: false }));
  }, []);

  const handleScrollWithTooltip = React.useCallback(() => {
    const debouncedScroll = debounce(() => {
      if (modalContentRef.current && !isUpdatingStateRef.current) {
        scrollPositionRef.current = modalContentRef.current.scrollTop;
      }
    }, 100);
    return debouncedScroll();
  }, []);

  React.useEffect(() => {
    if (!tooltip.show) return;

    const handleGlobalMouseMove = (event) => {
      const modal = modalContentRef.current;
      if (!modal || !tooltip.content) return;

      const modalRect = modal.getBoundingClientRect();

      if (
        event.clientX < modalRect.left ||
        event.clientX > modalRect.right ||
        event.clientY < modalRect.top ||
        event.clientY > modalRect.bottom
      ) {
        setTooltip((prev) => ({ ...prev, show: false }));
        return;
      }

      let x = event.clientX + 10;
      let y = event.clientY + 10;

      const tooltipWidth = 300;
      const tooltipHeight = 100;

      if (x + tooltipWidth > window.innerWidth - 20) {
        x = event.clientX - tooltipWidth - 10;
      }
      if (x < 10) x = 10;

      if (y + tooltipHeight > window.innerHeight - 20) {
        y = event.clientY - tooltipHeight - 10;
      }
      if (y < 10) y = 10;

      setTooltip((prev) => ({
        ...prev,
        position: { x, y },
      }));
    };

    document.addEventListener("mousemove", handleGlobalMouseMove);

    return () => {
      document.removeEventListener("mousemove", handleGlobalMouseMove);
    };
  }, [tooltip.show, tooltip.content]);

  React.useEffect(() => {
    if (isUpdatingStateRef.current) {
      preserveScrollPosition();
      isUpdatingStateRef.current = false;
    }
  });

  return {
    modalContentRef,
    scrollPositionRef,
    isUpdatingStateRef,
    tooltip,
    setTooltip,
    preserveScrollPosition,
    saveScrollPosition,
    handleMouseMove,
    handleMouseEnter,
    handleMouseLeave,
    handleScrollWithTooltip,
  };
}
