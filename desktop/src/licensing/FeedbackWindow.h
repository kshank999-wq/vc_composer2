// Help > Comments and Suggestions...: a feature to suggest, a workflow to
// improve, a comment, or a problem, sent straight to the VC Composer team
// (vc-composer.com keeps it and emails it to comments@vc-composer.com, with
// the sender's address to answer). Signed in or not; the version and system
// go along so a suggestion can be acted on. Nothing is lost when the internet
// is down: the text stays, and Email Instead opens a mail to the same address.
#pragma once

#include <functional>

#include "licensing/Account.h"
#include "ui/AppContext.h"

namespace vcc::desktop {

/// Where comments go when they cannot be sent through the site.
inline constexpr const char* kFeedbackEmail = "comments@vc-composer.com";

class FeedbackPanel final : public juce::Component {
public:
    explicit FeedbackPanel(AppContext& context);
    ~FeedbackPanel() override;

    /// What kind: 0 feature suggestion, 1 workflow, 2 comment, 3 problem.
    void set_kind(int kind);
    juce::TextEditor& message_editor() noexcept { return message_; }
    juce::TextEditor& email_editor() noexcept { return email_; }
    /// The body sent to /api/feedback.
    json::Value body() const;
    /// Sends it (off the message thread); `done` runs after, on it.
    void send(std::function<void()> done = {});
    juce::String status_text() const { return status_.getText(); }
    bool sent() const noexcept { return sent_; }

    void resized() override;
    void paint(juce::Graphics& g) override;

    /// For the checks: what sends instead of the network.
    static std::function<Account::Reply(const json::Value&)>& sender_override();

private:
    void email_instead();
    void update_buttons();

    AppContext& context_;
    std::shared_ptr<bool> alive_ = std::make_shared<bool>(true);
    juce::Label title_, intro_, kind_label_, message_label_, email_label_, status_;
    juce::ComboBox kind_;
    juce::TextEditor message_, email_;
    juce::ToggleButton include_system_{"Include the VC Composer version and system (helps us act on it)"};
    juce::TextButton send_{"Send"}, email_instead_{"Email Instead"}, close_{"Close"};
    bool sending_ = false, sent_ = false;
};

void show_feedback_window(AppContext& context);
FeedbackPanel* feedback_panel();

}  // namespace vcc::desktop
