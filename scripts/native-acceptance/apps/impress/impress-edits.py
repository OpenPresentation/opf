# The edit cases in LibreOffice Impress (core/result/README.md, "Edit cases"), run by LibreOffice's own Python over UNO:
#
#   <libreoffice>/program/python impress-edits.py <plan.json> <answers.json>
#
# plan.json: { soffice, userDir, files: [{ id, input, dir, edits: [<case id>] }] }. One headless LibreOffice, started and stopped
# here, serves every file. Each case opens the input again read-only, makes one edit in memory, writes one PowerPoint copy to
# <dir>/edits/<case>.pptx and closes without saving.
# answers.json: { files: [{ id, edits: [{ id, status, what?, message?, seconds, crashed?, expect? }] }] }. `expect` says what the copy must
# hold, for edits.mjs: the words that were typed, or per chart the slide, its name, the value before and the value after.
import json
import os
import subprocess
import sys
import time
import uuid

import uno
from com.sun.star.beans import PropertyValue
from com.sun.star.lang import DisposedException

PPTX = 'Impress MS PowerPoint 2007 XML'
LINK = 'https://example.com/changed-in-libreoffice'
SHAPE = 'com.sun.star.drawing.'
PLACEHOLDER = 'com.sun.star.presentation.'


def properties(**values):
    result = []
    for name, value in values.items():
        item = PropertyValue()
        item.Name, item.Value = name, value
        result.append(item)
    return tuple(result)


def walk(shapes):
    """Every shape of a page or group, a group before its members."""
    for index in range(shapes.getCount()):
        shape = shapes.getByIndex(index)
        yield shape
        if shape.supportsService(SHAPE + 'GroupShape'):
            yield from walk(shape)


def all_shapes(document):
    pages = document.getDrawPages()
    for index in range(pages.getCount()):
        for shape in walk(pages.getByIndex(index)):
            yield index + 1, shape


def is_table(shape):
    return shape.ShapeType in (SHAPE + 'TableShape', PLACEHOLDER + 'TableShape')


def first_table(document, rows):
    for slide, shape in all_shapes(document):
        if is_table(shape) and shape.Model.Rows.Count >= rows:
            return slide, shape
    return None


def named(slide, shape):
    return "'%s' on slide %d" % (shape.Name, slide)


def cell_edit(document, change, what):
    hit = first_table(document, 1)
    if hit is None:
        return None, 'the file has no table'
    slide, shape = hit
    row = 1 if shape.Model.Rows.Count >= 2 else 0
    expect = change(shape.Model.getCellByPosition(0, row))
    return {'what': '%s row %d, column 1 of table %s' % (what, row + 1, named(slide, shape)), 'expect': {'slide': slide, **expect}}, None


def retype_cell(document):
    def change(cell):
        cell.setString('Retyped in LibreOffice')
        return {'text': 'Retyped in LibreOffice'}
    return cell_edit(document, change, 'retyped the text of')


def refill_cell(document):
    def change(cell):
        cell.FillStyle = uno.Enum('com.sun.star.drawing.FillStyle', 'SOLID')
        cell.FillColorTheme = -1  # else the copy keeps the theme color the cell held before, which picking a color in the window clears
        cell.FillColor = 0xFFC000
        return {'color': 'FFC000'}
    return cell_edit(document, change, 'refilled')


def add_row(document):
    hit = first_table(document, 1)
    if hit is None:
        return None, 'the file has no table'
    slide, shape = hit
    rows = shape.Model.Rows
    count = rows.Count
    rows.insertByIndex(count, 1)
    return {'what': 'added a row at the end of table %s' % named(slide, shape), 'expect': {'slide': slide, 'rows': count + 1}}, None


def delete_row(document):
    hit = first_table(document, 2)
    if hit is None:
        return None, 'the file has no table with two rows or more'
    slide, shape = hit
    rows = shape.Model.Rows
    count = rows.Count
    rows.removeByIndex(count - 1, 1)
    return {'what': 'deleted row %d of table %s' % (count, named(slide, shape)), 'expect': {'slide': slide, 'rows': count - 1}}, None


def link_portions(text):
    paragraphs = text.createEnumeration()
    while paragraphs.hasMoreElements():
        paragraph = paragraphs.nextElement()
        portions = paragraph.createEnumeration()
        while portions.hasMoreElements():
            portion = portions.nextElement()
            if portion.TextPortionType == 'TextField' and portion.TextField.supportsService('com.sun.star.text.TextField.URL'):
                yield portion


def is_text(shape):
    return hasattr(shape, 'getText') and hasattr(shape, 'getString') and not is_table(shape)


def change_link(document):
    for slide, shape in all_shapes(document):
        if not is_text(shape):
            continue
        for portion in link_portions(shape.getText()):
            old = portion.TextField.URL
            if not old.startswith('http'):
                continue
            # A field that is read from the text is a copy, so the link is replaced, as LibreOffice's own dialog does.
            field = document.createInstance('com.sun.star.text.TextField.URL')
            field.Representation, field.URL = portion.TextField.Representation, LINK
            shape.getText().insertTextContent(portion, field, True)
            return {'what': 'changed the address of a hyperlink on text on slide %d from %s to %s' % (slide, old, LINK), 'expect': {'slide': slide, 'link': LINK}}, None
    return None, 'no text on a slide has a hyperlink with a web address'


def is_placeholder(shape):
    return shape.ShapeType.startswith(PLACEHOLDER)


def add_paragraph(document):
    for slide, shape in all_shapes(document):
        if is_text(shape) and shape.getString() and not is_placeholder(shape):
            text = shape.getText()
            text.insertString(text.getEnd(), '\nAdded in LibreOffice', False)
            return {'what': 'added a paragraph at the end of %s' % named(slide, shape), 'expect': {'slide': slide, 'text': 'Added in LibreOffice'}}, None
    return None, 'the file has no text box with text'


def move_shape(document):
    pages = document.getDrawPages()
    for index in range(pages.getCount()):
        page = pages.getByIndex(index)
        for position in range(page.getCount()):
            shape = page.getByIndex(position)
            if is_placeholder(shape):
                continue
            place = shape.Position
            place.X += 1270  # 36 pt in hundredths of a millimeter
            shape.Position = place
            return {'what': 'moved %s 36 pt to the right' % named(index + 1, shape), 'expect': {'slide': index + 1, 'moved': shape.Name}}, None
    return None, 'the file has no shape outside the placeholders'


def change_chart_data(document):
    """Doubles the first number of the first series of every chart that keeps its own data."""
    changed, skipped = [], 0
    for slide, shape in all_shapes(document):
        if not shape.supportsService(SHAPE + 'OLE2Shape'):
            continue
        chart = shape.Model
        if chart is None or not chart.supportsService('com.sun.star.chart2.ChartDocument'):
            continue
        data = chart.getData()
        rows = [list(row) for row in data.getData()]
        empty = data.getNotANumber()
        spot = next(((r, c) for r, row in enumerate(rows) for c, value in enumerate(row) if value == value and value != empty and value != 0), None)
        if spot is None:
            skipped += 1
            continue
        row, column = spot
        before = rows[row][column]
        rows[row][column] = before * 2
        data.setData(tuple(tuple(line) for line in rows))
        changed.append({'slide': slide, 'chart': shape.Name, 'row': row, 'column': column, 'before': before, 'after': before * 2})
    if not changed:
        return None, 'the file has no chart that keeps its own data'
    what = 'doubled the first number of %d chart(s)%s' % (len(changed), ' (%d without a number)' % skipped if skipped else '')
    return {'what': what, 'expect': {'charts': changed}}, None


EDITS = {
    'retype-cell': retype_cell,
    'refill-cell': refill_cell,
    'change-link': change_link,
    'add-row': add_row,
    'delete-row': delete_row,
    'add-paragraph': add_paragraph,
    'move-shape': move_shape,
    'change-chart-data': change_chart_data,
}


class Office:
    """A headless LibreOffice, started again after a crash."""

    def __init__(self, soffice, user_dir):
        self.soffice, self.user_dir, self.process, self.desktop = soffice, user_dir, None, None

    def start(self):
        pipe = 'opf-edits-%s' % uuid.uuid4().hex
        self.process = subprocess.Popen([
            self.soffice, '--headless', '--norestore', '--nologo', '--nodefault', '--nolockcheck',
            '-env:UserInstallation=' + uno.systemPathToFileUrl(self.user_dir), '--accept=pipe,name=%s;urp;' % pipe,
        ])
        local = uno.getComponentContext()
        resolver = local.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', local)
        deadline = time.monotonic() + 120
        while True:
            try:
                context = resolver.resolve('uno:pipe,name=%s;urp;StarOffice.ComponentContext' % pipe)
                self.desktop = context.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop', context)
                return
            except Exception:
                if self.process.poll() is not None or time.monotonic() > deadline:
                    code = self.process.poll()
                    self.stop()
                    raise RuntimeError('LibreOffice did not answer (exit %s)' % code)
                time.sleep(0.25)

    def open(self, file):
        if self.desktop is None:
            self.start()
        document = self.desktop.loadComponentFromURL(uno.systemPathToFileUrl(file), '_blank', 0, properties(Hidden=True, ReadOnly=True))
        if document is None:
            raise RuntimeError('LibreOffice did not open the file')
        return document

    def stop(self):
        """Ends the process this object started, politely first."""
        if self.desktop is not None:
            try:
                self.desktop.terminate()
            except Exception:
                pass
        if self.process is not None:
            try:
                self.process.wait(30)
            except subprocess.TimeoutExpired:
                self.process.terminate()
                self.process.wait(30)
        self.process = self.desktop = None


def close(document):
    document.setModified(False)
    document.close(True)


def run_file(office, entry):
    """Each case on a freshly opened file. A case that does not apply changed nothing, so the next one uses the same document."""
    document, answers, cases, retried = None, [], list(entry['edits']), set()
    while cases:
        case = cases.pop(0)
        answer = {'id': case, 'status': 'failed'}
        started = time.monotonic()
        edited = True
        try:
            if document is None:
                document = office.open(entry['input'])
            done, why = EDITS[case](document)
            edited = done is not None
            if not edited:
                answer.update(status='not-run', message='not applicable: ' + why)
            else:
                folder = os.path.join(entry['dir'], 'edits')
                os.makedirs(folder, exist_ok=True)
                document.storeToURL(uno.systemPathToFileUrl(os.path.join(folder, case + '.pptx')), properties(FilterName=PPTX))
                answer.update(status='done', **done)
        except DisposedException:
            office.stop()
            document = None
            if case not in retried:  # LibreOffice crashes now and then under remote control; the same edit works the next time
                retried.add(case)
                cases.insert(0, case)
                continue
            answer.update(crashed=True, message='LibreOffice crashed twice on this edit')
        except Exception as error:  # one case never stops the others
            answer['message'] = '%s: %s' % (type(error).__name__, error)
        if edited and document is not None:
            try:
                close(document)
            except DisposedException:
                # The copy was written before: the edit counts.
                answer.update(crashed=True, message='LibreOffice crashed while closing the file, after the copy was written')
                office.stop()
            except Exception as error:
                answer.update(status='failed', message='closing after the edit: %s' % error)
            document = None
        if case in retried and answer['status'] == 'done':
            answer.update(crashed=True, message='LibreOffice crashed at the first try')
        answer['seconds'] = round(time.monotonic() - started, 2)
        answers.append(answer)
    if document is not None:
        close(document)
    return answers


def main():
    with open(sys.argv[1], encoding='utf-8') as source:
        plan = json.load(source)
    office = Office(plan['soffice'], plan['userDir'])
    answers = {'files': []}
    try:
        for entry in plan['files']:
            answers['files'].append({'id': entry['id'], 'edits': run_file(office, entry)})
    finally:
        with open(sys.argv[2], 'w', encoding='utf-8') as target:
            json.dump(answers, target, ensure_ascii=False, indent=2)
        office.stop()


if __name__ == '__main__':
    main()
