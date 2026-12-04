#include "licensing/FeedbackWindow.h"

#include "licensing/Updater.h"
#include "ui/Dialogs.h"
#include "ui/Theme.h"

namespace vcc::desktop {

namespace {

juce::Component::SafePointer<dialogs::ToolWindow>& feedback_window()
{
    static juce::Component::SafePointer<dialogs::ToolWindow> w;
    return w;
}
FeedbackPanel*& panel_slot()
{
    static FeedbackPanel* p = nullptr;
    return p;
}

const char* const kKinds[] = {"suggestion", "workflow", "comment", "problem"};
const char* const kKindNames[] = {"Suggest a feature", "Improve a workflow", "A comment on VC Composer", "Report a problem"};

}  // namespace

std::function<Account::Reply(const json::Value&)>& FeedbackPanel::sender_override()
{
    static std::function<Account::Reply(const json::Value&)> f;
    return f;
}

FeedbackPanel::FeedbackPanel(AppContext& context) : context_(context)
{
    setComponentID("feedback_panel");
    panel_slot() = this;
    title_.setText("Comments and Suggestions", juce::dontSendNotification);
    title_.setFont(juce::FontOptions(17.0f, juce::Font::bold));
    intro_.setText("Tell us what would make VC Composer better for you: a feature you want, a workflow that could be "
                   "faster, anything you like or don't. It goes straight to the people who make it.",
                   juce::dontSendNotification);
    kind_label_.setText("What is it?", juce::dontSendNotification);
    message_label_.setText("Your comment or suggestion", juce::dontSendNotification);
    email_label_.setText("Your email (optional, if you'd like an answer)", juce::dontSendNotification);
    for (auto* l : {&title_, &intro_, &kind_label_, &message_label_, &email_label_, &status_}) {
        l->setColour(juce::Label::textColourId, l == &intro_ || l == &status_ ? colours::text_dim : colours::text);
        l->setJustificationType(juce::Justification::topLeft);
        l->setMinimumHorizontalScale(1.0f);
        addAndMakeVisible(*l);
    }
    for (int i = 0; i < 4; ++i) kind_.addItem(kKindNames[i], i + 1);
    kind_.setSelectedId(1, juce::dontSendNotification);
    kind_.setTitle("Kind of comment");
    addAndMakeVisible(kind_);

    message_.setMultiLine(true, true);
    message_.setReturnKeyStartsNewLine(true);
    message_.setScrollbarsShown(true);
    message_.setTitle("Your comment or suggestion");
    message_.setTextToShowWhenEmpty("For example: \"Let me drag a chord from the Chord Explorer straight onto a staff.\"",
                                    colours::text_dim);
    message_.onTextChange = [this] { update_buttons(); };
    addAndMakeVisible(message_);

    email_.setTitle("Your email");
    email_.setTextToShowWhenEmpty("you@example.com", colours::text_dim);
    email_.setText(Account::get().signed_in() ? Account::get().email() : juce::String(), juce::dontSendNotification);
    addAndMakeVisible(email_);

    include_system_.setToggleState(true, juce::dontSendNotification);
    include_system_.setColour(juce::ToggleButton::textColourId, colours::text);
    addAndMakeVisible(include_system_);

    send_.setComponentID("feedback_send");
    email_instead_.setTooltip(juce::String("Write it in your email app instead, to ") + kFeedbackEmail);
    send_.onClick = [this] { send(); };
    email_instead_.onClick = [this] { email_instead(); };
    close_.onClick = [this] {
        if (auto* w = findParentComponentOfClass<juce::DocumentWindow>()) w->closeButtonPressed();
    };
    for (auto* b : {&send_, &email_instead_, &close_}) addAndMakeVisible(*b);
    setSize(560, 490);
    update_buttons();
}

FeedbackPanel::~FeedbackPanel()
{
    *alive_ = false;
    if (panel_slot() == this) panel_slot() = nullptr;
}

void FeedbackPanel::set_kind(int kind) { kind_.setSelectedId(juce::jlimit(0, 3, kind) + 1, juce::sendNotificationSync); }

json::Value FeedbackPanel::body() const
{
    json::Object o{{"kind", std::string(kKinds[juce::jlimit(0, 3, kind_.getSelectedId() - 1)])},
                   {"message", message_.getText().trim().toStdString()}};
    if (const auto e = email_.getText().trim(); e.isNotEmpty()) o["email"] = e.toStdString();
    if (include_system_.getToggleState()) {
        o["appVersion"] = Updater::current_version().toStdString();
        o["platform"] = Account::platform().toStdString();
        o["os"] = juce::SystemStats::getOperatingSystemName().toStdString();
    }
    return o;
}

void FeedbackPanel::update_buttons()
{
    send_.setEnabled(!sending_ && message_.getText().trim().isNotEmpty());
    send_.setButtonText(sending_ ? "Sending..." : "Send");
}

void FeedbackPanel::send(std::function<void()> done)
{
    if (sending_ || message_.getText().trim().isEmpty()) {
        if (done) done();
        return;
    }
    const auto e = email_.getText().trim();
    if (e.isNotEmpty() && (!e.containsChar('@') || !e.fromFirstOccurrenceOf("@", false, false).containsChar('.'))) {
        status_.setText("That email address does not look right (or leave it empty).", juce::dontSendNotification);
        if (done) done();
        return;
    }
    sending_ = true;
    sent_ = false;
    status_.setText("Sending...", juce::dontSendNotification);
    update_buttons();
    const auto payload = body();
    auto sender = sender_override();
    juce::Thread::launch([this, alive = alive_, payload, sender, done = std::move(done)] {
        auto reply = std::make_shared<Account::Reply>(sender ? sender(payload)
                                                             : Account::get().post_public("/api/feedback", payload));
        juce::MessageManager::callAsync([this, alive, reply, done] {
            if (*alive) {
                sending_ = false;
                if (reply->ok()) {
                    sent_ = true;
                    message_.clear();
                    status_.setText("Thank you - it's on its way to the VC Composer team.", juce::dontSendNotification);
                    context_.status("Thank you: your comment was sent");
                } else {
                    status_.setText("It could not be sent (" + reply->error +
                                        "). Your text is still here: try again, or press Email Instead.",
                                    juce::dontSendNotification);
                }
                update_buttons();
            }
            if (done) done();
        });
    });
}

void FeedbackPanel::email_instead()
{
    const auto kind = kind_.getText();
    juce::String text = message_.getText().trim();
    if (include_system_.getToggleState())
        text << "\n\n--\nVC Composer " << Updater::current_version() << ", " << juce::SystemStats::getOperatingSystemName();
    juce::URL(juce::String("mailto:") + kFeedbackEmail + "?subject=" + juce::URL::addEscapeChars(kind, true) +
              "&body=" + juce::URL::addEscapeChars(text, true))
        .launchInDefaultBrowser();
}

void FeedbackPanel::paint(juce::Graphics& g) { g.fillAll(colours::background); }

void FeedbackPanel::resized()
{
    auto r = getLocalBounds().reduced(16);
    title_.setBounds(r.removeFromTop(26));
    intro_.setBounds(r.removeFromTop(56));
    r.removeFromTop(6);
    auto row = r.removeFromTop(26);
    kind_label_.setBounds(row.removeFromLeft(110));
    kind_.setBounds(row.removeFromLeft(260));
    r.removeFromTop(10);
    message_label_.setBounds(r.removeFromTop(20));
    auto bottom = r.removeFromBottom(30);
    r.removeFromBottom(8);
    status_.setBounds(r.removeFromBottom(36));
    include_system_.setBounds(r.removeFromBottom(24));
    r.removeFromBottom(4);
    email_.setBounds(r.removeFromBottom(26));
    email_label_.setBounds(r.removeFromBottom(20));
    r.removeFromBottom(6);
    message_.setBounds(r);
    close_.setBounds(bottom.removeFromRight(90));
    bottom.removeFromRight(8);
    send_.setBounds(bottom.removeFromRight(110));
    email_instead_.setBounds(bottom.removeFromLeft(130));
}

void show_feedback_window(AppContext& context)
{
    dialogs::show_tool(feedback_window(), "Comments and Suggestions", 560, 490,
                       [&context] { return new FeedbackPanel(context); });
    if (auto* p = panel_slot()) p->message_editor().grabKeyboardFocus();
}

FeedbackPanel* feedback_panel() { return panel_slot(); }

}  // namespace vcc::desktop
