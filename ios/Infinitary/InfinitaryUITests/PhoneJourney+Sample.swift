import XCTest

/// The sample part (scripts/phone-test-plan.ts): its test and the steps only it takes.
extension PhoneJourney {
    /// The first screen's sample (docs/ios.md, "The sample"): made-up cards, tasks and Activity drawn by the app's own
    /// views, with no computer joined. Data: the sample's own English words. Completion: an answered card leaves and its
    /// task is done, a started task's Crewmate tab reads, a message gets the sample's fixed reply, Settings asks for no
    /// notifications, and leaving from the line under the bar or from Your computer
    /// returns to the first screen. On an iPad, the one with a keyboard's focus, the sample opens and leaves by keys
    /// (docs/keyboard.md, "A new feature"). The disposable test home stays unjoined.
    func testSample() async throws {
        try await launchFresh()
        // The first screen says the app needs Infinitary on a computer, and links where to get it.
        XCTAssertTrue(app.staticTexts["This app works with Infinitary on your computer."].exists, app.debugDescription)
        XCTAssertTrue(app.links["get-infinitary"].exists, app.debugDescription)
        let open = app.buttons["open-sample"]
        XCTAssertTrue(open.waitForPresence(timeout: 10), app.debugDescription)
        picture("sample-first-screen")

        let pad = UIDevice.current.userInterfaceIdiom == .pad
        if pad {
            // As PhoneKeys owns, each unmodified key is one actual input. Only the last has a visible result: the sample
            // opens once Return reaches the row, whichever of Tab and Down put the ring there. Xcode emits the physical
            // Return for LF.
            app.typeKey("\t", modifierFlags: [])
            app.typeKey(XCUIKeyboardKey.downArrow.rawValue, modifierFlags: [])
            app.typeKey("\n", modifierFlags: [])
        } else {
            tapOnPhone(open)
        }
        let photo = cardHeading("Pick the photo for the garden club’s home page")
        XCTAssertTrue(photo.waitForPresence(timeout: 10), app.debugDescription)
        XCTAssertTrue(app.staticTexts["This is a sample with made-up work."].exists, "The line under the bar says it is a sample")
        let choose = app.buttons["card-action-sunflowers"]
        XCTAssertTrue(choose.waitForPresence(timeout: 10), app.debugDescription)
        waitUntilEnabled(choose)
        picture("sample-home")

        // INF-14415 (docs/sharing.md, "A report of a model's words"): the sample shows Report too, and its Send, once a
        // reason is picked, says the sample sends nothing; on an iPad, Command-Return sends.
        let flag = app.buttons["card-report"]
        XCTAssertTrue(flag.waitForPresence(timeout: 10), "The sample's first mate card offers Report: \(app.debugDescription)")
        tapOnPhone(flag)
        let reportSend = app.buttons["report-send"]
        XCTAssertTrue(reportSend.waitForPresence(timeout: 10), app.debugDescription)
        XCTAssertFalse(reportSend.isEnabled, "Send waits for a reason")
        XCTAssertEqual(app.staticTexts["report-fact-2"].label, "That your first mate wrote it")
        XCTAssertEqual(app.staticTexts["report-fact-4"].label, "This phone’s kind and the version of Infinitary on Sample computer")
        let offensive = app.buttons["report-reason-offensive"]
        tapOnPhone(offensive)
        XCTAssertEqual(waitForPhonePredicate(NSPredicate(format: "isEnabled == true"), object: reportSend, timeout: 10), .completed,
                       "The sample's Send works once a reason is picked: \(app.debugDescription)")
        if pad { try await pressPhoneKey(XCUIKeyboardKey.return.rawValue, modifiers: .command, in: app) } else { tapOnPhone(reportSend) }
        let reportLine = app.staticTexts["report-line"]
        XCTAssertTrue(reportLine.waitForPresence(timeout: 10), app.debugDescription)
        XCTAssertEqual(reportLine.label, "This is the sample, so nothing was sent.")
        XCTAssertEqual(app.staticTexts["report-more"].label, "To say more, type /feedback in the message box.")
        let reportDone = app.buttons["report-done"]
        XCTAssertTrue(reportDone.exists, "Done takes Send's place: \(app.debugDescription)")
        picture("sample-report-sent")
        tapOnPhone(reportDone)
        XCTAssertTrue(reportDone.waitForAbsence(timeout: 10), app.debugDescription)
        XCTAssertTrue(photo.exists, "Reporting leaves the card where it was")

        // A message gets the sample's one fixed reply, and stays on this phone; sending closes the keyboard (MessageComposer).
        let input = app.textFields["message-box"]
        focusForPhoneTyping(input, in: app); input.typeText("When is the plant swap?")
        tapOnPhone(app.buttons["send-message"])
        let reply = app.descendants(matching: .any).matching(identifier: "last-turn-reply").firstMatch
        XCTAssertTrue(reply.waitForPresence(timeout: 10), app.debugDescription)
        XCTAssertTrue(reply.label.contains("This is a sample, so your message stayed on this phone."), reply.label)
        XCTAssertTrue(app.keyboards.firstMatch.waitForAbsence(timeout: 10), "Sending closes the keyboard")
        picture("sample-reply")

        // Answering a card takes it off the stack, and its task moves to Done.
        tapOnPhone(choose)
        XCTAssertTrue(photo.waitForAbsence(timeout: 10), "The answered card left the stack")
        tab("Tasks")
        let newsletter = app.buttons["task-sample-3"]
        XCTAssertTrue(newsletter.waitForPresence(timeout: 10), app.debugDescription)
        XCTAssertTrue(newsletter.label.contains("Write the spring newsletter"), newsletter.label)
        XCTAssertFalse(app.buttons["group-waiting"].exists, "Nothing waits on you once the photo card is answered")
        picture("sample-tasks")
        // A started task's record reads its Crewmate tab with no fault line.
        tapOnPhone(newsletter)
        let crewmateTab = app.buttons["record-tab-crewmate"]
        XCTAssertTrue(crewmateTab.waitForPresence(timeout: 10), app.debugDescription); tapOnPhone(crewmateTab)
        XCTAssertEqual(waitForPhonePredicate(NSPredicate(format: "selected == true"), object: crewmateTab, timeout: 10), .completed)
        XCTAssertTrue(app.staticTexts["No session lines to show yet."].waitForPresence(timeout: 10), app.debugDescription)
        XCTAssertFalse(app.staticTexts["This crewmate's session could not be read."].exists, app.debugDescription)
        picture("sample-crewmate")
        tapOnPhone(app.buttons["close-record"])
        tab("Activity")
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "identifier == 'activity-text' AND label CONTAINS %@",
            "Started writing the spring newsletter")).firstMatch.waitForPresence(timeout: 10), app.debugDescription)
        picture("sample-activity")

        // Settings opens from the keyboard, and the computer's page leaves the sample.
        try await pressPhoneKey(",", modifiers: .command, in: app)
        // INF-14041: the First mate side shows the sample computer's own row, and none of the pages a computer answers.
        XCTAssertTrue(app.buttons["phone-settings-computer"].waitForPresence(timeout: 10), app.debugDescription)
        XCTAssertFalse(app.buttons["phone-settings-integrations"].exists, "The sample shows only this phone's own pages")
        showThisPhoneSide()
        // The sample asks for no notifications (docs/ios.md, "The sample").
        XCTAssertFalse(app.buttons["phone-settings-notifications"].exists, "The sample asks for no notifications: \(app.debugDescription)")
        XCTAssertTrue(app.buttons["phone-settings-appearance"].exists, app.debugDescription)
        picture("sample-settings-this-phone")
        let about = app.buttons["phone-settings-about"]
        tapOnPhone(about)
        XCTAssertTrue(app.staticTexts["app-version"].waitForPresence(timeout: 10), app.debugDescription)
        // PENN-44: Penny has no privacy page and no store lists its app yet, so About offers neither link.
        XCTAssertFalse(app.links["privacy-policy"].exists || app.links["app-store"].exists, app.debugDescription)
        picture("sample-settings-about")
        // Back from About shows the This phone side it was opened from.
        tapOnPhone(app.buttons["phone-settings-back"])
        XCTAssertTrue(about.waitForPresence(timeout: 10), app.debugDescription)
        closeComputerDetails()
        try await pressPhoneKey("i", modifiers: .command, in: app)
        XCTAssertTrue(app.staticTexts["home-name"].waitForPresence(timeout: 10), app.debugDescription)
        XCTAssertEqual(app.staticTexts["home-name"].label, "Sample computer")
        XCTAssertFalse(app.buttons["add-computer"].exists, "The sample's page adds no computer")
        // The sample's page says what this phone may do, and offers no Tailscale in this app.
        XCTAssertTrue(app.staticTexts["this-phone-capability"].exists, app.debugDescription)
        XCTAssertFalse(app.descendants(matching: .any)["tailscale-section"].exists, "The sample offers no Tailscale: \(app.debugDescription)")
        let leave = app.buttons.matching(identifier: "leave-sample").firstMatch
        // On an iPad keyboard Return leaves from the page as it opens, with nothing focused first.
        if pad { app.typeKey("\n", modifierFlags: []) } else { tapOnPhone(leave) }
        XCTAssertTrue(app.buttons["paste-link"].waitForPresence(timeout: 10), "Leaving returns to the first screen")

        // The line under the bar leaves too, and a sample opened again starts over.
        tapOnPhone(app.buttons["open-sample"])
        XCTAssertTrue(photo.waitForPresence(timeout: 10), "The sample starts over: \(app.debugDescription)")
        tapOnPhone(app.buttons.matching(identifier: "leave-sample").firstMatch)
        XCTAssertTrue(app.buttons["paste-link"].waitForPresence(timeout: 10), "Leaving returns to the first screen")
        let state = try await home("state", method: "GET")
        XCTAssertEqual((state["devices"] as? [Any])?.count, 0, "The sample joined nothing")
    }
}

@MainActor final class NamePictures: XCTestCase {
    private let folder = "/tmp/pictures"
    private func keep(_ name: String) throws {
        try FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: true)
        try XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(folder)/\(name).png"))
    }
    func testPictures() throws {
        continueAfterFailure = true
        let app = XCUIApplication()
        app.launch()
        let open = app.buttons["open-sample"]
        XCTAssertTrue(open.waitForExistence(timeout: 60), app.debugDescription)
        sleep(2)
        try keep("iphone-first-screen")
        open.tap()
        sleep(6)
        try keep("iphone-sample")
        let settings = app.buttons["phone-settings"]
        XCTAssertTrue(settings.waitForExistence(timeout: 20), app.debugDescription)
        settings.tap()
        sleep(3)
        let about = app.buttons["phone-settings-about"]
        if !about.exists {
            app.descendants(matching: .any)["phone-settings-sides"].firstMatch.buttons.matching(NSPredicate(format: "selected == false")).firstMatch.tap()
        }
        if about.waitForExistence(timeout: 10) { about.tap(); sleep(3); try keep("iphone-about") }
        XCUIDevice.shared.press(.home)
        sleep(3)
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        for name in ["Penny", "Infinitary"] {
            for _ in 0..<3 where !springboard.icons[name].firstMatch.isHittable && springboard.icons[name].firstMatch.exists { springboard.swipeLeft(); sleep(1) }
            if springboard.icons[name].firstMatch.exists { print("HOME-SCREEN-NAME \(name)") }
        }
        try keep("iphone-home-screen")
    }
}
