<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Libraries\Transaction;
use App\Models\EvaluationAnswerModel;
use App\Models\EvaluationFormModel;
use App\Models\EvaluationQuestionModel;
use App\Models\EvaluationResponseModel;
use App\Services\EvaluationService;
use App\Services\NotificationService;
use App\Services\RegistrationService;
use CodeIgniter\Database\RawSql;
use Throwable;

/**
 * Evaluation form builder, responses, summary and email invitations.
 * Once responses exist, questions can be reworded or reordered but not removed or retyped.
 */
class EvaluationController extends OrganizerBaseController
{
    /**
     * GET /api/organizer/events/{eventId}/evaluation
     */
    public function show(int $eventId)
    {
        $this->ownedEvent($eventId);

        return $this->success($this->formPayload($eventId));
    }

    /**
     * PUT /api/organizer/events/{eventId}/evaluation
     * {title, instructions?, opens_at?, closes_at?, is_active?, questions?: [{id?, question_text, type, rating_scale?, is_required?, sort_order?}]}
     * When "questions" is sent, the question list is synchronised (only allowed before any response).
     */
    public function save(int $eventId)
    {
        $this->ownedEvent($eventId);
        $service  = new EvaluationService();
        $forms    = new EvaluationFormModel();
        $existing = $service->formForEvent($eventId);
        $input    = $this->normalizeDates($this->payload(), ['opens_at', 'closes_at']);
        $required = $existing === null ? 'required' : 'if_exist|required';

        $data = $this->validateOrFail($this->only($input, ['title', 'instructions', 'opens_at', 'closes_at', 'is_active']), [
            'title'        => "{$required}|string|max_length[200]",
            'instructions' => 'permit_empty|string|max_length[5000]',
            'opens_at'     => 'permit_empty|valid_date[Y-m-d H:i:s]',
            'closes_at'    => 'permit_empty|valid_date[Y-m-d H:i:s]',
            'is_active'    => 'permit_empty|in_list[0,1]',
        ]);

        foreach (['instructions', 'opens_at', 'closes_at'] as $field) {
            if (array_key_exists($field, $data) && $data[$field] === '') {
                $data[$field] = null;
            }
        }
        if (array_key_exists('is_active', $data)) {
            $data['is_active'] = (int) ($data['is_active'] === '' ? 0 : $data['is_active']);
        }

        $merged = array_merge($existing ?? [], $data);
        if (! empty($merged['opens_at']) && ! empty($merged['closes_at']) && $merged['closes_at'] <= $merged['opens_at']) {
            throw ApiException::validation(['closes_at' => 'The evaluation must close after it opens.']);
        }

        $questions = $input['questions'] ?? null;
        if ($questions !== null && ! is_array($questions)) {
            throw ApiException::validation(['questions' => 'questions must be a list.']);
        }

        Transaction::run(function () use ($forms, $existing, $data, $eventId, $questions, $service): void {
            if ($existing === null) {
                $formId = (int) $forms->insert($data + ['event_id' => $eventId, 'is_active' => 0], true);
            } else {
                $formId = (int) $existing['id'];
                if ($data !== []) {
                    $forms->update($formId, $data);
                }
            }

            if ($questions !== null) {
                if ($service->responseCount($formId) > 0) {
                    throw ApiException::conflict('This evaluation already has responses; edit questions one at a time instead.');
                }
                $this->syncQuestions($formId, $questions);
            }
        });

        return $this->success($this->formPayload($eventId), 'Evaluation saved.');
    }

    /**
     * POST /api/organizer/events/{eventId}/evaluation/questions
     * {question_text, type: rating|text, rating_scale?: 5, is_required?: true, sort_order?}
     */
    public function addQuestion(int $eventId)
    {
        $this->ownedEvent($eventId);
        $form = $this->form($eventId);

        if ((new EvaluationService())->responseCount((int) $form['id']) > 0) {
            throw ApiException::conflict('This evaluation already has responses; new questions cannot be added.');
        }

        $data  = $this->validateQuestion($this->payload(), false);
        $model = new EvaluationQuestionModel();
        $data['sort_order'] ??= $model->where('evaluation_form_id', $form['id'])->countAllResults();
        $id = $model->insert($data + ['evaluation_form_id' => $form['id']], true);

        return $this->created($model->find($id), 'Question added.');
    }

    /**
     * PUT /api/organizer/events/{eventId}/evaluation/questions/{id}
     */
    public function updateQuestion(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $form     = $this->form($eventId);
        $model    = new EvaluationQuestionModel();
        $question = $model->where('evaluation_form_id', $form['id'])->find($id);

        if ($question === null) {
            throw ApiException::notFound('Question');
        }

        $data = $this->validateQuestion($this->payload(), true);

        if ((new EvaluationService())->responseCount((int) $form['id']) > 0) {
            foreach (['type', 'rating_scale'] as $locked) {
                if (array_key_exists($locked, $data) && (string) $data[$locked] !== (string) $question[$locked]) {
                    throw ApiException::conflict('The question type and rating scale cannot change after responses were received.');
                }
            }
        }

        if ($data !== []) {
            $model->update($id, $data);
        }

        return $this->success($model->find($id), 'Question updated.');
    }

    /**
     * DELETE /api/organizer/events/{eventId}/evaluation/questions/{id}
     */
    public function deleteQuestion(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $form  = $this->form($eventId);
        $model = new EvaluationQuestionModel();

        if ($model->where('evaluation_form_id', $form['id'])->find($id) === null) {
            throw ApiException::notFound('Question');
        }
        if ((new EvaluationService())->responseCount((int) $form['id']) > 0) {
            throw ApiException::conflict('Questions cannot be deleted after responses were received.');
        }

        $model->delete($id);

        return $this->success(null, 'Question deleted.');
    }

    /**
     * GET /api/organizer/events/{eventId}/evaluation/responses?page=&per_page=
     */
    public function responses(int $eventId)
    {
        $this->ownedEvent($eventId);
        $form = $this->form($eventId);

        $model = (new EvaluationResponseModel())
            ->select('evaluation_responses.*, registrations.registration_code,
                      participants.first_name, participants.middle_name, participants.last_name, participants.email')
            ->join('registrations', 'registrations.id = evaluation_responses.registration_id')
            ->join('participants', 'participants.id = registrations.participant_id')
            ->where('evaluation_responses.evaluation_form_id', $form['id'])
            ->orderBy('evaluation_responses.submitted_at', 'DESC');

        [$rows, $meta] = $this->paginateModel($model, 25);

        $answers = [];
        if ($rows !== []) {
            foreach ((new EvaluationAnswerModel())->whereIn('evaluation_response_id', array_column($rows, 'id'))->findAll() as $answer) {
                $answers[$answer['evaluation_response_id']][] = $answer;
            }
        }

        foreach ($rows as &$row) {
            $row['full_name'] = kitakit_full_name($row, false);
            $row['answers']   = $answers[$row['id']] ?? [];
        }

        return $this->success($rows, 'OK', 200, $meta);
    }

    /**
     * GET /api/organizer/events/{eventId}/evaluation/summary
     */
    public function summary(int $eventId)
    {
        $this->ownedEvent($eventId);
        $form    = $this->form($eventId);
        $service = new EvaluationService();

        $confirmed = db_connect()->table('registrations')->where('event_id', $eventId)->where('status', 'confirmed')->countAllResults();
        $responses = $service->responseCount((int) $form['id']);

        return $this->success([
            'form_id'         => (int) $form['id'],
            'responses'       => $responses,
            'confirmed'       => $confirmed,
            'response_rate'   => $confirmed > 0 ? round($responses / $confirmed * 100, 1) : 0.0,
            'questions'       => $service->summary((int) $form['id']),
        ]);
    }

    /**
     * POST /api/organizer/events/{eventId}/evaluation/invite {only_attended?: true}
     * Emails the evaluation link to confirmed registrants who have not answered yet.
     */
    public function invite(int $eventId)
{
    $this->ownedEvent($eventId);

    $form = $this->form($eventId);
    $service = new EvaluationService();

    if (
        ($reason = $service->closedReason($form))
        !== null
    ) {
        throw ApiException::unprocessable(
            $reason .
            ' Activate the evaluation before inviting participants.'
        );
    }

    if (
        trim(
            config('Kitakit')->evaluationLinkPath
        ) === ''
    ) {
        throw ApiException::unprocessable(
            'Set kitakit.evaluationLinkPath to /evaluate/{token} on the server.'
        );
    }

    (new \App\Services\OrganizerGmailService())
        ->requireConnection(
            $this->organizerId()
        );

    $db = db_connect();
    $lockName = 'kitakit-invites-' . $eventId;

    $lock = $db->query(
        'SELECT GET_LOCK(?, 0) AS acquired',
        [$lockName]
    )->getRowArray();

    if ((int) $lock['acquired'] !== 1) {
        throw ApiException::conflict(
            'An invitation batch is already running. Please wait.'
        );
    }

    try {
        $onlyAttended = kitakit_bool(
            $this->payload()['only_attended'] ?? true
        );

        $query = $db->table('registrations r')
            ->select('r.id')
            ->where('r.event_id', $eventId)
            ->where('r.status', 'confirmed')
            ->where(
                new RawSql(
                    'NOT EXISTS (
                        SELECT 1
                        FROM evaluation_responses er
                        WHERE er.registration_id = r.id
                          AND er.evaluation_form_id = ' .
                    (int) $form['id'] .
                    ')'
                )
            );

        if ($onlyAttended) {
            $query->where(
                new RawSql(
                    'EXISTS (
                        SELECT 1
                        FROM attendance_records a
                        WHERE a.registration_id = r.id
                    )'
                )
            );
        }

        // Continue with participants who have not been invited.
        // Failed attempts can also be retried from email history.
        $query->where(
            new RawSql(
                "NOT EXISTS (
                    SELECT 1
                    FROM email_logs el
                    WHERE el.registration_id = r.id
                      AND el.type = 'evaluation_invite'
                      AND el.status IN ('sent', 'queued')
                )"
            )
        );

        $query->limit(25);

        $ids = array_column(
            $query->get()->getResultArray(),
            'id'
        );

        $registrations = new RegistrationService();
        $notifier = new NotificationService();

        $result = [
            'recipients' => count($ids),
            'sent' => 0,
            'failed' => 0,
            'queued' => 0,
        ];

        @set_time_limit(0);

        foreach ($ids as $id) {
            try {
                $log = $notifier->evaluationInvite(
                    $registrations->bundle((int) $id),
                    $form
                );

                $result[$log['status']]++;
            } catch (Throwable $e) {
                $result['failed']++;

                log_message(
                    'error',
                    'Evaluation invite failed: {message}',
                    ['message' => $e->getMessage()]
                );
            }
        }

        return $this->success(
            $result,
            "Evaluation invitations sent to {$result['sent']} of {$result['recipients']} participant(s)."
        );
    } finally {
        $db->query(
            'SELECT RELEASE_LOCK(?)',
            [$lockName]
        );
    }
}

    // ------------------------------------------------------------------

    /**
     * @return array<string, mixed>
     */
    private function form(int $eventId): array
    {
        $form = (new EvaluationService())->formForEvent($eventId);
        if ($form === null) {
            throw ApiException::notFound('Evaluation form');
        }

        return $form;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function formPayload(int $eventId): ?array
    {
        $service = new EvaluationService();
        $form    = $service->formForEvent($eventId);

        if ($form === null) {
            return null;
        }

        return $form + [
            'questions'     => $service->questions((int) $form['id']),
            'responses'     => $service->responseCount((int) $form['id']),
            'open'          => $service->closedReason($form) === null,
            'closed_reason' => $service->closedReason($form),
        ];
    }

    /**
     * @param array<string, mixed> $input
     *
     * @return array<string, mixed>
     */
    private function validateQuestion(array $input, bool $partial): array
    {
        $required = $partial ? 'if_exist|required' : 'required';
        $data     = $this->validateOrFail($this->only($input, ['question_text', 'type', 'rating_scale', 'is_required', 'sort_order']), [
            'question_text' => "{$required}|string|max_length[500]",
            'type'          => "{$required}|in_list[rating,text]",
            'rating_scale'  => 'permit_empty|is_natural_no_zero|greater_than_equal_to[2]|less_than_equal_to[10]',
            'is_required'   => 'permit_empty|in_list[0,1]',
            'sort_order'    => 'permit_empty|is_natural',
        ]);

        foreach (['rating_scale' => 5, 'is_required' => 1, 'sort_order' => null] as $field => $default) {
            if (array_key_exists($field, $data) && $data[$field] === '') {
                if ($default === null) {
                    unset($data[$field]);
                } else {
                    $data[$field] = $default;
                }
            }
        }
        if (isset($data['is_required'])) {
            $data['is_required'] = (int) $data['is_required'];
        }

        return $data;
    }

    /**
     * @param list<array<string, mixed>> $questions
     */
    private function syncQuestions(int $formId, array $questions): void
    {
        $model  = new EvaluationQuestionModel();
        $keep   = [];
        $errors = [];

        foreach (array_values($questions) as $index => $question) {
            if (! is_array($question)) {
                $errors["questions.{$index}"] = 'Each question must be an object.';

                continue;
            }

            try {
                $data = $this->validateQuestion($question, false);
            } catch (ApiException $e) {
                foreach ($e->getErrors() as $field => $message) {
                    $errors["questions.{$index}.{$field}"] = $message;
                }

                continue;
            }

            $data['sort_order'] ??= $index;
            $data['rating_scale'] ??= 5;
            $data['is_required'] ??= 1;

            $id = isset($question['id']) ? (int) $question['id'] : 0;
            if ($id > 0 && $model->where('evaluation_form_id', $formId)->find($id) !== null) {
                $model->update($id, $data);
                $keep[] = $id;
            } else {
                $keep[] = (int) $model->insert($data + ['evaluation_form_id' => $formId], true);
            }
        }

        if ($errors !== []) {
            throw ApiException::validation($errors);
        }

        $delete = $model->where('evaluation_form_id', $formId);
        if ($keep !== []) {
            $delete->whereNotIn('id', $keep);
        }
        $delete->delete();
    }
}
