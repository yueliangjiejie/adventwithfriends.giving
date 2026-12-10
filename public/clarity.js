// Only the published site records visits. Local QA and Pages previews stay out of Clarity.
if (location.hostname === "adventwithfriends.giving") {
  window.clarity = window.clarity || function () {
    (window.clarity.q = window.clarity.q || []).push(arguments);
  };
  window.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://www.clarity.ms/tag/zo7tyqetgq";
  document.head.append(script);
}
